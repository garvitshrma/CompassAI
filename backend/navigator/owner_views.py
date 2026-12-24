import json
import re

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.core.cache import cache
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import redirect
from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from navigator import chat
from navigator import discord
from navigator import followup
from navigator import style as widget_style
from navigator import verification
from navigator.models import OpenQuestion, VisitorQuestion, Workspace, new_link_code, new_verification_token
from navigator.public_crawl import crawl, website_parts
from navigator.state import get_site_lock

LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}

ASSETS = settings.BASE_DIR.parent / "frontend" / "dist"
if not (ASSETS / "index.html").is_file():
    ASSETS = settings.BASE_DIR / "owner_ui"


def asset(path):
    response = FileResponse(path.open("rb"))
    if path.suffix == ".js":
        # Declare UTF-8 so quotes like ’ survive on pages that don't set a charset.
        response["Content-Type"] = "text/javascript; charset=utf-8"
    return response


@require_GET
def frontend(request):
    entry = ASSETS / "index.html"
    if entry.is_file():
        return asset(entry)
    if settings.CSRF_TRUSTED_ORIGINS:
        return redirect(settings.CSRF_TRUSTED_ORIGINS[0].rstrip("/") + request.path)
    return JsonResponse({"message": "Compass API", "health": "/health"})


@require_GET
def frontend_asset(request, filename):
    path = ASSETS / "assets" / filename
    if not path.is_file():
        raise Http404
    return asset(path)


@require_GET
def widget(request):
    path = settings.BASE_DIR.parent / "widget" / "compass-widget.js"
    if not path.is_file():
        path = settings.BASE_DIR / "compass-widget.js"
    return asset(path)


def payload(request):
    try:
        data = json.loads(request.body)
        if isinstance(data, dict):
            return data
    except (ValueError, UnicodeError):
        pass
    return {}


def error(message, status=400):
    return JsonResponse({"error": message}, status=status)


@require_http_methods(["GET", "POST"])
@never_cache
@ensure_csrf_cookie
def session(request):
    if request.method == "GET":
        return JsonResponse({"authenticated": request.user.is_authenticated})
    data = payload(request)
    action = data.get("action")
    if action == "logout":
        logout(request)
        return JsonResponse({"ok": True})
    if action == "signup":
        form = UserCreationForm(data=data)
    elif action == "login":
        form = AuthenticationForm(request, data=data)
    else:
        return error("Choose sign in or create an account.")
    if not form.is_valid():
        return error(" ".join(str(message) for messages in form.errors.values() for message in messages))
    user = form.save() if action == "signup" else form.get_user()
    login(request, user)
    return JsonResponse({"ok": True})


def appearance(workspace):
    return {
        **{field: getattr(workspace, field) for field in ("name", "greeting", "accent", "side")},
        "style": widget_style.merged(workspace.style),
    }


def current_domain(workspace):
    try:
        return verification.domain_of(workspace.website) if workspace.website else ""
    except ValueError:
        return ""


def is_verified(workspace):
    domain = current_domain(workspace)
    return bool(domain) and workspace.verified_domain == domain


def details(workspace):
    current = workspace.website == workspace.indexed_website
    sections = workspace.sections if current else []
    domain = current_domain(workspace)
    verified = is_verified(workspace)
    installed = verified and bool(workspace.last_seen_at) and \
        verification.belongs_to(verification.origin_host(workspace.last_seen_origin), domain)
    return {
        **appearance(workspace),
        "id": str(workspace.public_id),
        "website": workspace.website,
        "knowledge": workspace.knowledge,
        "crawled_at": workspace.crawled_at if current else None,
        "pages": len({section["url"] for section in sections}),
        "sections": len(sections),
        "indexed_pages": sorted({section["url"] for section in sections})[:50],
        "username": workspace.owner.get_username(),
        "verification": {
            "domain": domain,
            "verified": verified,
            "method": workspace.verification_method if verified else "",
            "verified_at": workspace.verified_at if verified else None,
            "token": workspace.verification_token,
            "instructions": verification.instructions(workspace.verification_token, domain),
        },
        "installation": {
            "detected": installed,
            "origin": workspace.last_seen_origin if installed else "",
            "seen_at": workspace.last_seen_at if installed else None,
        },
    }


@require_http_methods(["GET", "POST"])
@never_cache
def workspace(request):
    if not request.user.is_authenticated:
        return error("Sign in to manage your Compass.", 401)
    item, _ = Workspace.objects.get_or_create(owner=request.user)
    if request.method == "GET":
        return JsonResponse(details(item))

    data = payload(request)
    limits = {"name": 60, "greeting": 240, "accent": 7, "side": 5, "website": 200, "knowledge": 16000}
    fields = {}
    for key, limit in limits.items():
        value = data.get(key)
        if not isinstance(value, str) or len(value.strip()) > limit:
            return error(f"Check the {key} field. It can contain up to {limit} characters.")
        fields[key] = value.strip()
    if not fields["name"] or not fields["greeting"]:
        return error("Enter a widget name and welcome message.")
    if fields["side"] not in {"left", "right"}:
        return error("Choose a widget position.")
    if fields["accent"] and not re.fullmatch(r"#[0-9a-fA-F]{6}", fields["accent"]):
        return error("Enter a six-digit hex color.")
    if fields["website"]:
        try:
            website_parts(fields["website"])
        except ValueError:
            return error("Enter a public HTTP or HTTPS website URL.")
    if "style" in data:
        style, problem = widget_style.clean(data["style"])
        if problem:
            return error(problem)
        fields["style"] = style
    Workspace.objects.filter(pk=item.pk).update(**fields)
    item.refresh_from_db()
    return JsonResponse(details(item))


@require_POST
@never_cache
def crawl_website(request):
    if not request.user.is_authenticated:
        return error("Sign in to index your website.", 401)
    item = Workspace.objects.filter(owner=request.user).first()
    if not item or not item.website:
        return error("Save a website URL before indexing.")
    lock = get_site_lock(f"owner:{item.pk}")
    if not lock.acquire(blocking=False):
        return error("Compass is already indexing this website.", 409)
    try:
        sections = crawl(item.website)
        if not sections:
            return error("Compass found no readable public pages at that URL.", 422)
        updated = Workspace.objects.filter(pk=item.pk, website=item.website).update(
            sections=sections, indexed_website=item.website, crawled_at=timezone.now()
        )
        if not updated:
            return error("The website URL changed during indexing. Try again.", 409)
        item.refresh_from_db()
        return JsonResponse(details(item))
    finally:
        lock.release()


@require_POST
@never_cache
def verify_website(request):
    if not request.user.is_authenticated:
        return error("Sign in to verify your website.", 401)
    item = Workspace.objects.filter(owner=request.user).first()
    if not item or not item.website:
        return error("Save your website URL before verifying it.")
    method = payload(request).get("method")
    lock = get_site_lock(f"verify:{item.pk}")
    if not lock.acquire(blocking=False):
        return error("Compass is already checking this website.", 409)
    try:
        domain = verification.verify(item.website, item.verification_token, method)
    except verification.VerificationFailed as failure:
        return error(str(failure), 422)
    finally:
        lock.release()
    Workspace.objects.filter(pk=item.pk).update(
        verified_domain=domain, verification_method=method, verified_at=timezone.now())
    item.refresh_from_db()
    return JsonResponse(details(item))


@require_POST
@never_cache
def rotate_token(request):
    if not request.user.is_authenticated:
        return error("Sign in to manage verification.", 401)
    item, _ = Workspace.objects.get_or_create(owner=request.user)
    Workspace.objects.filter(pk=item.pk).update(
        verification_token=new_verification_token(), verified_domain="",
        verification_method="", verified_at=None)
    item.refresh_from_db()
    return JsonResponse(details(item))


@require_GET
@never_cache
def insights(request):
    if not request.user.is_authenticated:
        return error("Sign in to see visitor questions.", 401)
    item, _ = Workspace.objects.get_or_create(owner=request.user)
    week = timezone.now() - timedelta(days=7)
    live = item.questions.filter(preview=False)
    totals = live.filter(created_at__gte=week).aggregate(
        asked=Count("id"), answered=Count("id", filter=Q(found=True)))
    unanswered = {}
    for question in live.filter(found=False).values_list("question", flat=True)[:200]:
        key = question.casefold().strip()
        if key not in unanswered:
            unanswered[key] = {"question": question, "count": 0}
        unanswered[key]["count"] += 1
    recent = [{"question": q.question, "found": q.found, "at": q.created_at}
              for q in live[:15]]
    return JsonResponse({
        "week": totals,
        "unanswered": sorted(unanswered.values(), key=lambda entry: -entry["count"])[:8],
        "recent": recent,
    })


def client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")


def throttled(request, item, limit=20, window=60):
    """Small fixed-window limit per visitor and widget. Lives in the process
    cache, which matches the single-worker deployment."""
    key = f"rate:{item.pk}:{client_ip(request)}:{int(timezone.now().timestamp() // window)}"
    if cache.add(key, 1, window):
        return False
    try:
        return cache.incr(key) > limit
    except ValueError:
        return False


def origin_access(request, item):
    """Decide whether a browser on this Origin may use the widget.

    Returns (allowed, preview). The Origin header is set by the browser and can't
    be changed by page scripts, so this stops other websites from embedding a
    copied script tag. A non-browser client can forge it; the rate limit and
    the LLM budget protect against that.
    """
    origin = request.headers.get("Origin", "")
    if not origin:
        return True, False
    own = {f"{request.scheme}://{request.get_host()}", *settings.CSRF_TRUSTED_ORIGINS}
    if origin.rstrip("/") in {value.rstrip("/") for value in own}:
        return True, True
    host = verification.origin_host(origin)
    if host in LOCAL_HOSTS:
        return True, True
    if is_verified(item) and verification.belongs_to(host, item.verified_domain):
        return True, False
    return False, False


def denied(item):
    if is_verified(item):
        return error("This Compass is set up for a different website.", 403)
    return error("This Compass isn’t verified for this website yet. "
                 "The site owner can verify it in Compass Studio.", 403)


@require_GET
@never_cache
def widget_config(request, public_id):
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    allowed, preview = origin_access(request, item)
    if not allowed:
        return denied(item)
    origin = request.headers.get("Origin", "")
    if origin and not preview:
        stale = not item.last_seen_at or timezone.now() - item.last_seen_at > timedelta(minutes=10)
        if stale or item.last_seen_origin != origin:
            Workspace.objects.filter(pk=item.pk).update(last_seen_origin=origin[:300], last_seen_at=timezone.now())
    config = appearance(item)
    style = config.pop("style")
    suggestions = style.pop("suggestions") or chat.suggestions(item.knowledge)
    return JsonResponse({**config, **style, "suggestions": suggestions})


@csrf_exempt
@require_POST
@never_cache
def widget_query(request, public_id):
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    allowed, preview = origin_access(request, item)
    if not allowed:
        return denied(item)
    if throttled(request, item):
        return error("You’re asking quickly. Wait a minute and try again.", 429)
    data = payload(request)
    question = data.get("query")
    if not isinstance(question, str) or not question.strip() or len(question) > 500:
        return error("Enter a question with up to 500 characters.")
    history = data.get("history", [])
    if (not isinstance(history, list) or len(history) > 6
            or any(not isinstance(turn, str) or len(turn) > 500 for turn in history)):
        return error("Send up to six previous questions, each with up to 500 characters.")
    result = chat.answer(item, question.strip(), [turn.strip() for turn in history if turn.strip()])
    VisitorQuestion.objects.create(workspace=item, question=question.strip()[:500],
                                   found=bool(result.get("found")), preview=preview)
    if not result.get("found") and followup.record(item, question, data.get("visitor")):
        result["followup"] = True
    return JsonResponse(result)


@require_GET
@never_cache
def widget_inbox(request, public_id):
    """Team replies waiting for one visitor of this widget."""
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    allowed, _ = origin_access(request, item)
    if not allowed:
        return denied(item)
    visitor = request.GET.get("visitor", "")
    if not followup.valid_visitor(visitor):
        return JsonResponse({"items": [], "pending": False})
    if throttled(request, item, limit=30):
        return error("Too many requests. Try again in a minute.", 429)
    return JsonResponse(followup.inbox(item, visitor))


@require_http_methods(["GET", "POST"])
@never_cache
def discord_settings(request):
    if not request.user.is_authenticated:
        return error("Sign in to connect Discord.", 401)
    item, _ = Workspace.objects.get_or_create(owner=request.user)
    if request.method == "POST":
        action = payload(request).get("action")
        if action == "test":
            if not discord.configured() or not item.discord_channel_id:
                return error("Link a Discord channel first.")
            try:
                sent = discord.send_test(item)
            except discord.DiscordError as exc:
                return error(exc.hint(item.discord_channel_name), 502)
            except Exception:
                return error("Compass couldn’t reach Discord. Try again in a moment.", 502)
            return JsonResponse({"ok": True, "sent": sent})
        if action == "unlink":
            item.discord_guild_id = item.discord_channel_id = item.discord_channel_name = ""
        elif action != "rotate":
            return error("Unknown action.")
        item.discord_link_code = new_link_code()
        item.save(update_fields=["discord_guild_id", "discord_channel_id", "discord_channel_name",
                                 "discord_link_code"])
    questions = item.open_questions
    return JsonResponse({
        "configured": discord.configured(),
        "invite_url": discord.invite_url() if discord.configured() else "",
        "code": item.discord_link_code,
        "linked": bool(item.discord_channel_id),
        "channel": item.discord_channel_name,
        "open": questions.filter(status=OpenQuestion.OPEN).count(),
        "answered": questions.filter(status=OpenQuestion.ANSWERED).count(),
    })
