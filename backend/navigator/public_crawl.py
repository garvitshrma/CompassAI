"""Fetch public website pages through a bounded, same-site crawler."""
import ipaddress
import socket
import time
from collections import deque
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import urllib3
from bs4 import BeautifulSoup
from requests.certs import where

from core.indexer import UA, _clean_url, _is_html_url, chunk_rendered

MAX_BYTES = 1_500_000


def website_parts(url):
    parts = urlsplit(url)
    if (parts.scheme not in {"http", "https"} or not parts.hostname
            or parts.username is not None or parts.password is not None
            or parts.port not in {None, {"http": 80, "https": 443}[parts.scheme]}):
        raise ValueError("Enter a public HTTP or HTTPS website URL.")
    return parts


def site_host(parts):
    return parts.hostname.lower().removeprefix("www.")


def fetch(url, domain, deadline):
    for _ in range(5):
        remaining = deadline - time.monotonic()
        parts = website_parts(url)
        if remaining <= 0 or site_host(parts) != domain:
            return None
        port = 443 if parts.scheme == "https" else 80
        addresses = socket.getaddrinfo(parts.hostname, port, type=socket.SOCK_STREAM)
        address = addresses[0][4][0]
        ip = ipaddress.ip_address(address)
        if not ip.is_global or ip.is_multicast:
            return None
        options = {"timeout": min(5, remaining), "retries": False}
        if parts.scheme == "https":
            pool = urllib3.HTTPSConnectionPool(address, port, server_hostname=parts.hostname,
                                               assert_hostname=parts.hostname, ca_certs=where(), **options)
        else:
            pool = urllib3.HTTPConnectionPool(address, port, **options)
        with pool:
            target = parts.path or "/"
            if parts.query:
                target += "?" + parts.query
            response = pool.urlopen("GET", target, redirect=False, preload_content=False,
                                    headers={"Host": parts.netloc, "User-Agent": UA, "Accept-Encoding": "identity"})
            try:
                location = response.headers.get("Location")
                if response.status in {301, 302, 303, 307, 308} and location:
                    url = urljoin(url, location)
                    continue
                if response.status != 200:
                    return None
                data = bytearray()
                for block in response.stream(16_384, decode_content=False):
                    data.extend(block)
                    if len(data) > MAX_BYTES or time.monotonic() >= deadline:
                        return None
                return url, response.headers.get("Content-Type", "").lower(), bytes(data)
            finally:
                response.close()
    return None


def crawl(website):
    domain = site_host(website_parts(website))
    deadline = time.monotonic() + 28

    def read(url):
        try:
            return fetch(url, domain, deadline)
        except (OSError, ValueError, urllib3.exceptions.HTTPError):
            return None

    robots = RobotFileParser()
    rules = read(urljoin(website, "/robots.txt"))
    robots.parse(rules[2].decode("utf-8", errors="replace").splitlines() if rules else [])
    pending = deque([_clean_url(website)])
    seen = set(pending)
    visited = set()
    sections = []
    for _ in range(16):
        if not pending or time.monotonic() >= deadline or len(sections) >= 150:
            break
        url = pending.popleft()
        if not robots.can_fetch(UA, url):
            continue
        page = read(url)
        if not page or "text/html" not in page[1]:
            continue
        final_url, _, html = page
        if final_url in visited or not robots.can_fetch(UA, final_url):
            continue
        visited.add(final_url)
        soup = BeautifulSoup(html, "html.parser")
        title = soup.title.get_text(" ", strip=True) if soup.title else ""
        sections.extend(chunk_rendered(str(soup), final_url, title))
        for link in soup.find_all("a", href=True, limit=200):
            try:
                target = _clean_url(urljoin(final_url, link["href"]))
                if (target not in seen and site_host(website_parts(target)) == domain
                        and _is_html_url(target)):
                    pending.append(target)
                    seen.add(target)
            except ValueError:
                continue
    sections = sections[:150]
    for index, section in enumerate(sections):
        section["id"] = index
    return sections
