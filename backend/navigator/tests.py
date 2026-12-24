import json
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase

from navigator import verification
from navigator.models import VisitorQuestion, Workspace


def page(html):
    return ("https://example.com/", "text/html", html.encode())


class VerificationChecks(TestCase):
    def test_meta_tag_matches(self):
        html = '<html><head><meta name="compass-site-verification" content="abc123"></head></html>'
        with mock.patch.object(verification, "fetch", return_value=page(html)):
            verification.check_meta("example.com", "abc123")

    def test_meta_tag_with_wrong_value(self):
        html = '<meta name="compass-site-verification" content="someone-else">'
        with mock.patch.object(verification, "fetch", return_value=page(html)):
            with self.assertRaisesMessage(verification.VerificationFailed, "doesn’t match"):
                verification.check_meta("example.com", "abc123")

    def test_missing_meta_tag(self):
        with mock.patch.object(verification, "fetch", return_value=page("<html></html>")):
            with self.assertRaisesMessage(verification.VerificationFailed, "No Compass meta tag"):
                verification.check_meta("example.com", "abc123")

    def test_hosted_file(self):
        with mock.patch.object(verification, "fetch", return_value=("u", "text/plain", b"abc123\n")):
            verification.check_file("example.com", "abc123")

    def test_dns_record(self):
        with mock.patch.object(verification, "txt_records",
                               return_value=["v=spf1 -all", "compass-site-verification=abc123"]):
            verification.check_dns("example.com", "abc123")

    def test_origin_host(self):
        self.assertEqual(verification.origin_host("https://www.Example.com"), "example.com")
        self.assertEqual(verification.origin_host("http://localhost:5173"), "localhost")
        self.assertEqual(verification.origin_host("null"), "")
        self.assertTrue(verification.belongs_to("shop.example.com", "example.com"))
        self.assertFalse(verification.belongs_to("notexample.com", "example.com"))


class OwnerFlow(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user("owner", password="Xk9#mPq2vL")
        self.client.force_login(self.user)
        self.workspace = Workspace.objects.create(
            owner=self.user, website="https://example.com",
            knowledge="What are your hours?\nNine to five.")

    def post(self, path, data, **headers):
        return self.client.post(path, json.dumps(data), content_type="application/json", headers=headers)

    def test_tokens_are_unique(self):
        other = Workspace.objects.create(owner=get_user_model().objects.create_user("b", password="x"))
        self.assertNotEqual(self.workspace.verification_token, other.verification_token)

    def test_verify_success_then_domain_change_unverifies(self):
        with mock.patch.object(verification, "check_meta") as check:
            response = self.post("/owner/verify", {"method": "meta"})
        self.assertEqual(response.status_code, 200, response.content)
        check.assert_called_once_with("example.com", self.workspace.verification_token)
        self.assertTrue(response.json()["verification"]["verified"])

        self.workspace.refresh_from_db()
        self.workspace.website = "https://other.org"
        self.workspace.save()
        self.assertFalse(self.client.get("/owner/workspace").json()["verification"]["verified"])

    def test_verify_failure_message(self):
        failure = verification.VerificationFailed("No Compass meta tag on your homepage.")
        with mock.patch.object(verification, "check_meta", side_effect=failure):
            response = self.post("/owner/verify", {"method": "meta"})
        self.assertEqual(response.status_code, 422)
        self.assertIn("No Compass meta tag", response.json()["error"])

    def test_rotate_clears_verification(self):
        Workspace.objects.filter(pk=self.workspace.pk).update(verified_domain="example.com")
        old = self.workspace.verification_token
        data = self.post("/owner/verification/rotate", {}).json()
        self.assertNotEqual(data["verification"]["token"], old)
        self.assertFalse(data["verification"]["verified"])

    def query(self, origin):
        url = f"/embed/{self.workspace.public_id}/query"
        return self.client.post(url, json.dumps({"query": "What are your hours?"}),
                                content_type="application/json", headers={"Origin": origin})

    def test_unverified_widget_refuses_other_sites(self):
        response = self.query("https://example.com")
        self.assertEqual(response.status_code, 403)
        self.assertIn("isn’t verified", response.json()["error"])

    def test_local_and_dashboard_preview_work_unverified(self):
        self.assertEqual(self.query("http://localhost:5173").status_code, 200)
        self.assertEqual(self.query("http://testserver").status_code, 200)
        self.assertTrue(all(q.preview for q in VisitorQuestion.objects.all()))

    def test_verified_widget_answers_and_records(self):
        Workspace.objects.filter(pk=self.workspace.pk).update(verified_domain="example.com")
        response = self.query("https://www.example.com")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["explanation"], "Nine to five.")
        self.assertEqual(self.query("https://evil.test").status_code, 403)
        stats = self.client.get("/owner/insights").json()
        self.assertEqual(stats["week"], {"asked": 1, "answered": 1})

    def test_config_records_installation(self):
        Workspace.objects.filter(pk=self.workspace.pk).update(verified_domain="example.com")
        self.client.get(f"/embed/{self.workspace.public_id}/config", headers={"Origin": "https://example.com"})
        installation = self.client.get("/owner/workspace").json()["installation"]
        self.assertTrue(installation["detected"])
        self.assertEqual(installation["origin"], "https://example.com")

    def test_rate_limit(self):
        Workspace.objects.filter(pk=self.workspace.pk).update(verified_domain="example.com")
        codes = [self.query("https://example.com").status_code for _ in range(22)]
        self.assertIn(429, codes)


class WidgetStyle(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("styler", password="Xk9#mPq2vL")
        self.client.force_login(self.user)
        self.workspace = Workspace.objects.create(owner=self.user, knowledge="What are your hours?\nNine to five.")
        self.base = {"name": "Guide", "greeting": "Hi", "accent": "", "side": "right",
                     "website": "", "knowledge": self.workspace.knowledge}

    def save(self, style):
        return self.client.post("/owner/workspace", json.dumps({**self.base, "style": style}),
                                content_type="application/json")

    def test_defaults_and_knowledge_suggestions(self):
        config = self.client.get(f"/embed/{self.workspace.public_id}/config").json()
        self.assertEqual(config["theme"], "auto")
        self.assertEqual(config["home_title"], "How can we help?")
        self.assertEqual(config["suggestions"], ["What are your hours?"])

    def test_saved_style_reaches_widget(self):
        response = self.save({"theme": "dark", "launcher": "label", "label": "Need help?",
                              "suggestions": ["Where is pricing?", "  "], "offset": 30, "auto_open": 5})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["style"]["suggestions"], ["Where is pricing?"])
        config = self.client.get(f"/embed/{self.workspace.public_id}/config").json()
        self.assertEqual((config["theme"], config["label"], config["offset"]), ("dark", "Need help?", 30))
        self.assertEqual(config["suggestions"], ["Where is pricing?"])

    def test_invalid_style_rejected(self):
        for bad in ({"theme": "neon"}, {"offset": 500}, {"suggestions": ["x"] * 5},
                    {"launcher": "label", "label": ""}, {"hide_mobile": "yes"}, {"auto_open": True},
                    {"link_label": "GitHub", "link_url": ""}, {"link_label": "x", "link_url": "javascript:alert(1)"}):
            self.assertEqual(self.save(bad).status_code, 400, bad)

    def test_greeting_link(self):
        response = self.save({"link_label": "Star on GitHub", "link_url": "https://github.com/garvitshrma/compassai"})
        self.assertEqual(response.status_code, 200, response.content)
        config = self.client.get(f"/embed/{self.workspace.public_id}/config").json()
        self.assertEqual(config["link_url"], "https://github.com/garvitshrma/compassai")

    def test_post_without_style_keeps_it(self):
        self.save({"theme": "light"})
        self.client.post("/owner/workspace", json.dumps(self.base), content_type="application/json")
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.style["theme"], "light")


from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from django.test import override_settings

from navigator import discord
from navigator.models import Follower, OpenQuestion

SIGNING_KEY = Ed25519PrivateKey.generate()
PUBLIC_HEX = SIGNING_KEY.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()
VISITOR = "a" * 32


@override_settings(DISCORD_APPLICATION_ID="123", DISCORD_PUBLIC_KEY=PUBLIC_HEX,
                   DISCORD_BOT_TOKEN="token", DISCORD_SYNC=True)
class AskTheTeam(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user("owner", password="Xk9#mPq2vL")
        self.workspace = Workspace.objects.create(
            owner=self.user, website="https://example.com", verified_domain="example.com",
            knowledge="What are your hours?\nNine to five.",
            discord_guild_id="g1", discord_channel_id="c1", discord_channel_name="questions")
        self.calls = []
        patcher = mock.patch.object(discord, "api", side_effect=self.fake_api)
        patcher.start()
        self.addCleanup(patcher.stop)

    def fake_api(self, method, path, payload=None):
        self.calls.append((method, path, payload))
        return {"id": "m1"}

    def ask(self, question, visitor=VISITOR):
        return self.client.post(f"/embed/{self.workspace.public_id}/query",
                                json.dumps({"query": question, "visitor": visitor}),
                                content_type="application/json", headers={"Origin": "https://example.com"})

    def interact(self, body):
        raw = json.dumps(body).encode()
        timestamp = "1700000000"
        signature = SIGNING_KEY.sign(timestamp.encode() + raw).hex()
        return self.client.post("/discord/interactions", raw, content_type="application/json",
                                headers={"X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp})

    def inbox(self, visitor=VISITOR):
        return self.client.get(f"/embed/{self.workspace.public_id}/inbox", {"visitor": visitor},
                               headers={"Origin": "https://example.com"}).json()

    def test_unanswered_question_goes_to_discord_once(self):
        response = self.ask("Do you sell pizza?")
        self.assertFalse(response.json()["found"])
        self.assertTrue(response.json()["followup"])
        self.assertEqual(self.calls[0][:2], ("POST", "/channels/c1/messages"))
        question = OpenQuestion.objects.get()
        self.assertEqual(question.discord_message_id, "m1")
        # Same question from another visitor: one row, count updated, message edited.
        self.ask("do you sell PIZZA", visitor="b" * 32)
        question.refresh_from_db()
        self.assertEqual(question.ask_count, 2)
        self.assertEqual(self.calls[-1][:2], ("PATCH", "/channels/c1/messages/m1"))
        self.assertEqual(OpenQuestion.objects.count(), 1)

    def test_answered_questions_and_unlinked_sites_are_not_sent(self):
        self.assertNotIn("followup", self.ask("What are your hours?").json())
        Workspace.objects.filter(pk=self.workspace.pk).update(discord_channel_id="")
        self.assertNotIn("followup", self.ask("Do you sell pizza?").json())
        self.assertNotIn("followup", self.ask("Do you deliver?", visitor="not-a-valid-id").json())
        self.assertEqual(self.calls, [])

    def test_visitor_flood_is_capped(self):
        flags = [self.ask(f"Do you sell item number {n}?").json().get("followup") for n in range(8)]
        self.assertEqual(flags.count(True), 5)

    def test_bad_signature_rejected(self):
        response = self.client.post("/discord/interactions", b'{"type":1}', content_type="application/json",
                                    headers={"X-Signature-Ed25519": "00" * 64, "X-Signature-Timestamp": "1"})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.interact({"type": 1}).json(), {"type": 1})

    def test_link_channel_with_code(self):
        other = Workspace.objects.create(owner=get_user_model().objects.create_user("o2", password="Xk9#mPq2vL"))
        code = other.discord_link_code
        self.assertNotEqual(code, self.workspace.discord_link_code)
        response = self.interact({"type": 2, "guild_id": "g9", "channel_id": "c9", "channel": {"name": "help"},
                                  "data": {"name": "compass-link", "options": [{"name": "code", "value": code.lower()}]}})
        self.assertIn("linked", response.json()["data"]["content"])
        other.refresh_from_db()
        self.assertEqual((other.discord_guild_id, other.discord_channel_id, other.discord_channel_name),
                         ("g9", "c9", "help"))
        self.assertNotEqual(other.discord_link_code, code)  # one-time code
        again = self.interact({"type": 2, "guild_id": "g9", "channel_id": "c9",
                               "data": {"name": "compass-link", "options": [{"name": "code", "value": code}]}})
        self.assertIn("isn’t valid", again.json()["data"]["content"])

    def test_answer_flow_reaches_visitor_and_knowledge(self):
        self.ask("Do you sell pizza?")
        question = OpenQuestion.objects.get()
        self.assertEqual(self.inbox(), {"items": [], "pending": True})
        modal = self.interact({"type": 3, "guild_id": "g1", "data": {"custom_id": f"compass:answer:{question.pk}"}})
        self.assertEqual(modal.json()["type"], 9)
        done = self.interact({"type": 5, "guild_id": "g1", "member": {"user": {"username": "garvit"}},
                              "data": {"custom_id": f"compass:reply:{question.pk}", "components": [
                                  {"type": 1, "components": [{"custom_id": "answer", "value": "Yes!\n\nOn Fridays."}]}]}})
        body = done.json()
        self.assertEqual(body["type"], 7)
        self.assertEqual(body["data"]["components"], [])
        self.assertIn("garvit", body["data"]["embeds"][0]["footer"]["text"])
        waiting = self.inbox()
        self.assertEqual(waiting["items"][0]["answer"], "Yes!\n\nOn Fridays.")
        self.assertEqual(self.inbox()["items"], [])  # delivered once
        self.workspace.refresh_from_db()
        self.assertTrue(self.workspace.knowledge.endswith("Do you sell pizza?\nYes!\nOn Fridays."))
        # Compass now answers it by itself.
        self.assertTrue(self.ask("Do you sell pizza?").json()["found"])

    def test_other_server_cannot_answer(self):
        self.ask("Do you sell pizza?")
        question = OpenQuestion.objects.get()
        response = self.interact({"type": 3, "guild_id": "intruder",
                                  "data": {"custom_id": f"compass:dismiss:{question.pk}"}})
        self.assertIn("isn’t linked", response.json()["data"]["content"])
        question.refresh_from_db()
        self.assertEqual(question.status, OpenQuestion.OPEN)

    def test_dismiss(self):
        self.ask("Do you sell pizza?")
        question = OpenQuestion.objects.get()
        self.interact({"type": 3, "guild_id": "g1", "member": {"user": {"global_name": "Garvit"}},
                       "data": {"custom_id": f"compass:dismiss:{question.pk}"}})
        question.refresh_from_db()
        self.assertEqual(question.status, OpenQuestion.DISMISSED)
        self.assertEqual(self.inbox(), {"items": [], "pending": False})

    def test_owner_settings(self):
        self.client.force_login(self.user)
        state = self.client.get("/owner/discord").json()
        self.assertTrue(state["linked"])
        self.assertIn("client_id=123", state["invite_url"])
        unlinked = self.client.post("/owner/discord", json.dumps({"action": "unlink"}),
                                    content_type="application/json").json()
        self.assertFalse(unlinked["linked"])
        self.assertNotEqual(unlinked["code"], state["code"])


@override_settings(DISCORD_APPLICATION_ID="123", DISCORD_PUBLIC_KEY=PUBLIC_HEX,
                   DISCORD_BOT_TOKEN="token", DISCORD_SYNC=True)
class DiscordErrors(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user("owner", password="Xk9#mPq2vL")
        self.workspace = Workspace.objects.create(
            owner=self.user, website="https://example.com", verified_domain="example.com",
            discord_guild_id="g1", discord_channel_id="c1", discord_channel_name="team")
        self.client.force_login(self.user)
        self.fail_with = discord.DiscordError(403, 50001, "Missing Access")

    def fake_api(self, method, path, payload=None):
        if self.fail_with:
            raise self.fail_with
        return {"id": "m9"}

    def test_test_message_explains_and_resends(self):
        with mock.patch.object(discord, "api", side_effect=self.fake_api):
            with mock.patch.object(discord, "dispatch", side_effect=lambda f, *a: None):
                self.client.post(f"/embed/{self.workspace.public_id}/query",
                                 json.dumps({"query": "Do you sell pizza?", "visitor": VISITOR}),
                                 content_type="application/json", headers={"Origin": "https://example.com"})
            response = self.client.post("/owner/discord", json.dumps({"action": "test"}),
                                        content_type="application/json")
            self.assertEqual(response.status_code, 502)
            self.assertIn("can’t see or post in #team", response.json()["error"])
            self.fail_with = None
            response = self.client.post("/owner/discord", json.dumps({"action": "test"}),
                                        content_type="application/json")
            self.assertEqual(response.json(), {"ok": True, "sent": 1})
            self.assertEqual(OpenQuestion.objects.get().discord_message_id, "m9")

    def test_failed_post_is_retried_on_next_ask(self):
        with mock.patch.object(discord, "api", side_effect=self.fake_api):
            ask = lambda v: self.client.post(f"/embed/{self.workspace.public_id}/query",
                                             json.dumps({"query": "Do you sell pizza?", "visitor": v}),
                                             content_type="application/json", headers={"Origin": "https://example.com"})
            with self.assertRaises(discord.DiscordError):
                ask(VISITOR)  # inline in tests; in production the thread logs it
            self.fail_with = None
            ask("b" * 32)
            self.assertEqual(OpenQuestion.objects.get().discord_message_id, "m9")
