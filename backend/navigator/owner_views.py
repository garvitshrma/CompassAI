import json
import logging
import re
from functools import lru_cache

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.http import FileResponse, JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from rapidfuzz import fuzz

from navigator.models import Workspace
from navigator.public_crawl import crawl, website_parts
from navigator.state import STATE, get_site_lock

ASSETS = settings.BASE_DIR.parent / "dashboard" / "public"
if not (ASSETS / "index.html").is_file():
    ASSETS = settings.BASE_DIR / "owner_ui"
log = logging.getLogger("compass")


def asset(path):
    return FileResponse(path.open("rb"))


@require_GET
def landing(request):
    return asset(ASSETS / "index.html")


@require_GET
@never_cache
@ensure_csrf_cookie
def account(request):
    return asset(ASSETS / "account.html")


@require_GET
@never_cache
@ensure_csrf_cookie
def dashboard(request):
    if not request.user.is_authenticated:
        return redirect("/account")
    return asset(ASSETS / "dashboard.html")


@require_GET
def stylesheet(request):
    return asset(ASSETS / "compass" / "style.css")


@require_GET
def javascript(request):
    return asset(ASSETS / "compass" / "app.js")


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
    return {field: getattr(workspace, field) for field in ("name", "greeting", "accent", "side")}


def details(workspace):
    current = workspace.website == workspace.indexed_website
    sections = workspace.sections if current else []
    return {
        **appearance(workspace),
        "id": str(workspace.public_id),
        "website": workspace.website,
        "knowledge": workspace.knowledge,
        "crawled_at": workspace.crawled_at if current else None,
        "pages": len({section["url"] for section in sections}),
        "sections": len(sections),
        "username": workspace.owner.get_username(),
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


@require_GET
@never_cache
def widget_config(request, public_id):
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    return JsonResponse(appearance(item))


def owner_sections(knowledge):
    for paragraph in re.split(r"\n\s*\n", knowledge):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        title, separator, body = paragraph.partition("\n")
        explicit = bool(separator and title.rstrip().endswith("?") and body.strip())
        yield {
            "heading": title if explicit else "From the site owner",
            "content": body.strip() if explicit else paragraph,
            "question": title if explicit else "",
            "url": "",
            "selector": None,
            "level": "p",
            "page_title": "Owner knowledge",
        }


@lru_cache(maxsize=12)
def embedded(serialized):
    from core.retrieval import _encode, build_text

    sections = json.loads(serialized)
    return sections, _encode([build_text(section) for section in sections])


@csrf_exempt
@require_POST
@never_cache
def widget_query(request, public_id):
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    question = payload(request).get("query")
    if not isinstance(question, str) or not question.strip() or len(question) > 500:
        return error("Enter a question with up to 500 characters.")
    question = question.strip()
    owner = list(owner_sections(item.knowledge))
    crawled = item.sections if item.website == item.indexed_website else []
    normalized = " ".join(re.findall(r"\w+", question.casefold()))
    for entry in owner:
        if entry["question"] and entry["content"] and fuzz.ratio(
            normalized, " ".join(re.findall(r"\w+", entry["question"].casefold()))
        ) >= 88:
            return JsonResponse({"found": True, "heading": entry["heading"], "explanation": entry["content"]})

    client = STATE["llm"]
    if client is None and (owner or crawled):
        from compass.boot import language_client

        client = language_client()
    if client is not None:
        from core.answer import answer

        for source in (owner, crawled):
            if not source:
                continue
            try:
                result = answer(question, *embedded(json.dumps(source)), client)
            except Exception:
                log.exception("Compass could not search the workspace index")
                break
            if result.get("found"):
                return JsonResponse(result)

    from core.retrieval import strip_filler

    target = strip_filler(question) or question
    candidates = [
        (fuzz.token_set_ratio(target.lower(), (entry["question"] or entry["content"]).lower()), entry)
        for entry in owner if entry["content"]
    ] + [
        (fuzz.token_set_ratio(target.lower(), section["heading"].lower()), section)
        for section in crawled if section.get("heading")
    ]
    score, section = max(candidates, key=lambda candidate: candidate[0], default=(0, {}))
    if score >= 75:
        return JsonResponse({
            "found": True, "heading": section["heading"], "explanation": section["content"][:1000],
            "url": section["url"], "selector": section["selector"],
        })
    return JsonResponse({"found": False, "reason": "I couldn’t find an answer in this site’s knowledge."})
