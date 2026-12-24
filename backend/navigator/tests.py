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
