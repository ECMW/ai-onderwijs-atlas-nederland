"""Check static menu destinations against the home navigation, including nested pages."""
import re
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from lesson_directory import generate_lesson_directory
from offer_directory import generate_offer_directory


def main_links(page, path):
    menus = re.findall(r'<nav[^>]*aria-label="Hoofdnavigatie"[^>]*>(.*?)</nav>', page, re.S)
    if len(menus) != 1:
        raise AssertionError(f"Expected one main navigation on {path}")
    return [(urljoin(path, href), unescape(text)) for href, text in
            re.findall(r'<a href="([^"]+)"[^>]*>([^<]+)</a>', menus[0])]


class StaticNavigationTests(unittest.TestCase):
    def test_native_menus_keep_main_routes_and_search_shortcuts(self):
        home = (ROOT / "index.html").read_text(encoding="utf-8")
        expected = main_links(home, "/") + [
            ("/lesmateriaal/", "Lesgids"), ("/aanbod/", "Aanbod van A tot Z"),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            generate_offer_directory(ROOT, site)
            generate_lesson_directory(ROOT, site / "lesmateriaal/index.html")
            for path in ("aanbod/", "aanbod/ai-waaier-voor-toetsen/", "lesmateriaal/",
                         "lesmateriaal/mbo/", "thema/ai-en-toetsing/"):
                with self.subTest(path=path):
                    page = (site / path / "index.html").read_text(encoding="utf-8")
                    header = page.split("</header>", 1)[0]
                    self.assertRegex(header, r'<details class="directory-menu">\s*<summary>Menu</summary>')
                    self.assertEqual(main_links(header, "/" + path), expected)
                    shortcut = ("Alle les- en werkmaterialen" if path == "lesmateriaal/"
                                else "Zoek en filter in de Atlas")
                    self.assertIn(shortcut, header.split("</details>", 1)[1])
