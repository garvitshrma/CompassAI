"""Prove that a Compass account controls the website it wants to serve.

Each workspace has a public token. The owner publishes it on their domain in
one of three ways, and Compass checks it from the outside:

  meta  <meta name="compass-site-verification" content="TOKEN"> on the homepage.
        The token can come from the site's .env (for example
        COMPASS_SITE_VERIFICATION) as long as the site renders it into the page.
  file  https://DOMAIN/.well-known/compass-verification.txt containing TOKEN.
  dns   A TXT record on DOMAIN with the value compass-site-verification=TOKEN.

A value that only lives in a server's environment can never be seen by Compass,
so the .env idea works only when the site prints the value into its HTML.
"""
import time

import requests
import urllib3
from bs4 import BeautifulSoup

from navigator.public_crawl import fetch, site_host, website_parts

META_NAME = "compass-site-verification"
FILE_PATH = "/.well-known/compass-verification.txt"
DNS_PREFIX = "compass-site-verification="
METHODS = ("meta", "file", "dns")
DOH_RESOLVERS = (
    "https://cloudflare-dns.com/dns-query",
    "https://dns.google/resolve",
)


class VerificationFailed(Exception):
    """Raised with a message that is safe and useful to show the owner."""


def domain_of(website):
    return site_host(website_parts(website))


def instructions(token, domain):
    return {
        "meta": f'<meta name="{META_NAME}" content="{token}" />',
        "env": f"COMPASS_SITE_VERIFICATION={token}",
        "file_url": f"https://{domain}{FILE_PATH}" if domain else FILE_PATH,
        "file_body": token,
        "dns_host": domain or "your domain",
        "dns_value": f"{DNS_PREFIX}{token}",
    }


def _get(url, domain):
    try:
        return fetch(url, domain, time.monotonic() + 10)
    except (OSError, ValueError, urllib3.exceptions.HTTPError):
        return None


def check_meta(domain, token):
    page = None
    for url in (f"https://{domain}/", f"https://www.{domain}/", f"http://{domain}/"):
        page = _get(url, domain)
        if page:
            break
    if not page:
        raise VerificationFailed(f"Compass couldn’t load https://{domain}/. Check the site is public and try again.")
    soup = BeautifulSoup(page[2], "html.parser")
    values = [tag.get("content", "").strip() for tag in soup.find_all("meta", attrs={"name": META_NAME})]
    if token in values:
        return
    if values:
        raise VerificationFailed("Found a Compass meta tag, but its value doesn’t match this account’s token.")
    raise VerificationFailed(
        "No Compass meta tag on your homepage. Put it inside <head> and publish the site. "
        "If it comes from an environment variable, check the variable is set where the site is built."
    )


def check_file(domain, token):
    for url in (f"https://{domain}{FILE_PATH}", f"https://www.{domain}{FILE_PATH}"):
        page = _get(url, domain)
        if page:
            if token in page[2][:2000].decode("utf-8", errors="replace"):
                return
            raise VerificationFailed(f"Found {FILE_PATH}, but it doesn’t contain this account’s token.")
    raise VerificationFailed(f"Compass couldn’t find https://{domain}{FILE_PATH}.")


def txt_records(domain):
    for resolver in DOH_RESOLVERS:
        try:
            response = requests.get(resolver, params={"name": domain, "type": "TXT"},
                                    headers={"Accept": "application/dns-json"}, timeout=5)
            response.raise_for_status()
            answers = response.json().get("Answer", [])
        except (requests.RequestException, ValueError):
            continue
        # TXT data arrives quoted, and long values are split into quoted chunks.
        return ["".join(part.strip('"') for part in answer.get("data", "").split('" "'))
                for answer in answers if answer.get("type") == 16]
    raise VerificationFailed("Compass couldn’t reach a DNS resolver. Try again in a minute.")


def check_dns(domain, token):
    records = txt_records(domain)
    if f"{DNS_PREFIX}{token}" in records:
        return
    if any(record.startswith(DNS_PREFIX) for record in records):
        raise VerificationFailed("Found a Compass TXT record, but its value doesn’t match this account’s token.")
    raise VerificationFailed(
        f"No Compass TXT record on {domain} yet. DNS changes can take up to an hour to appear."
    )


def verify(website, token, method):
    if method not in METHODS:
        raise VerificationFailed("Choose a verification method.")
    try:
        domain = domain_of(website)
    except ValueError:
        raise VerificationFailed("Save a public website URL before verifying.") from None
    globals()[f"check_{method}"](domain, token)
    return domain


def origin_host(origin):
    """Host part of an Origin header, without www. Empty for missing or opaque."""
    if not origin or origin == "null":
        return ""
    try:
        return site_host(website_parts(origin)) if "://" in origin else ""
    except ValueError:
        # website_parts rejects ports; local development origins carry one.
        host = origin.split("://", 1)[-1].split("/")[0].split(":")[0].lower()
        return host.removeprefix("www.")


def belongs_to(host, domain):
    return bool(domain) and (host == domain or host.endswith("." + domain))
