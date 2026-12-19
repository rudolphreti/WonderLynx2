"""Read a selected Drive folder into a fresh private directory outside the checkout."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
import urllib.parse
import urllib.request
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
FOLDER = "application/vnd.google-apps.folder"
EXPORT = {
    "application/vnd.google-apps.document": ("text/plain", ".txt"),
    "application/vnd.google-apps.spreadsheet": ("text/csv", ".csv"),
}
FORMATS = {".txt", ".md", ".csv", ".docx", ".odt", ".pdf", ".xlsx"}
LIMIT = 16 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def identifier(value):
    if not re.fullmatch(r"[A-Za-z0-9_-]{5,180}", value):
        raise ValueError("Podaj sam identyfikator folderu z adresu Drive.")
    return value


def read_drive(path, **params):
    token = os.environ.get("WL_DRIVE_READ_TOKEN")
    if not token:
        raise ValueError("Brak WL_DRIVE_READ_TOKEN w sekretach środowiska. Wymagany jest odczyt wybranego folderu.")
    url = "https://www.googleapis.com/drive/v3/files" + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=30) as response:
        payload = response.read(LIMIT + 1)
    if len(payload) > LIMIT:
        raise ValueError("Plik przekracza 16 MiB.")
    return payload


def documents(root, fetch):
    pending, seen = [identifier(root)], set()
    while pending:
        parent = pending.pop()
        if parent in seen:
            continue
        seen.add(parent)
        params = dict(q=f"'{parent}' in parents and trashed = false",
                      fields="nextPageToken,files(id,name,mimeType)", pageSize=100,
                      supportsAllDrives="true", includeItemsFromAllDrives="true")
        while True:
            page = json.loads(fetch("", **params))
            for entry in page["files"]:
                key = identifier(entry["id"])
                mime = entry["mimeType"]
                if mime == FOLDER:
                    pending.append(key)
                elif mime in EXPORT:
                    content, ext = EXPORT[mime]
                    yield key, ext, "/" + key + "/export", {"mimeType": content}
                elif Path(entry["name"]).suffix.lower() in FORMATS and not mime.startswith("application/vnd.google-apps."):
                    yield key, Path(entry["name"]).suffix.lower(), "/" + key, {"alt": "media", "supportsAllDrives": "true"}
            if not page.get("nextPageToken"):
                break
            params["pageToken"] = page["nextPageToken"]


def download(folder, dest, fetch=read_drive):
    dest = dest.resolve()
    if dest.is_relative_to(ROOT) or dest.exists():
        raise ValueError("Wybierz nowy folder poza repozytorium i serwerem WWW.")
    selected = list(documents(folder, fetch))
    if not selected:
        raise ValueError("Nie znaleziono dostępnych dokumentów. Sprawdź identyfikator i uprawnienia.")
    if len(selected) > 250:
        raise ValueError("Wybierz mniejszy podfolder dokumentacji (do 250 plików).")
    dest.mkdir(mode=0o700)
    size = 0
    for key, ext, path, params in selected:
        data = fetch(path, **params)
        size += len(data)
        if size > 200 * 1024 * 1024:
            raise ValueError("Przerwano pobieranie po osiągnięciu limitu 200 MiB.")
        with (dest / (key + ext)).open("xb") as file:
            file.write(data)
    return len(selected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder")
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    try:
        print("Pobrane dokumenty:", download(args.folder, args.directory))
    except HTTPError as exc:
        sys.exit(f"Drive HTTP {exc.code}. Sprawdź dostęp do folderu i ważność tokenu.")
    except (URLError, OSError):
        sys.exit("Sprawdź połączenie z API Drive i uprawnienia do zapisu w folderze prywatnym.")
    except ValueError as exc:
        sys.exit(str(exc))
