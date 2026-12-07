import json
import re

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from navigator import chat
from navigator.models import Workspace
from navigator.public_crawl import crawl, website_parts
from navigator.state import get_site_lock

ASSETS = settings.BASE_DIR.parent / "frontend" / "dist"
if not (ASSETS / "index.html").is_file():
    ASSETS = settings.BASE_DIR / "owner_ui"


def asset(path):
    return FileResponse(path.open("rb"))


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
    return JsonResponse({**appearance(item), "suggestions": chat.suggestions(item.knowledge)})


@csrf_exempt
@require_POST
@never_cache
def widget_query(request, public_id):
    item = Workspace.objects.filter(public_id=public_id).first()
    if not item:
        return error("This Compass could not be found.", 404)
    data = payload(request)
    question = data.get("query")
    if not isinstance(question, str) or not question.strip() or len(question) > 500:
        return error("Enter a question with up to 500 characters.")
    history = data.get("history", [])
    if (not isinstance(history, list) or len(history) > 6
            or any(not isinstance(turn, str) or len(turn) > 500 for turn in history)):
        return error("Send up to six previous questions, each with up to 500 characters.")
    return JsonResponse(chat.answer(item, question.strip(), [turn.strip() for turn in history if turn.strip()]))
