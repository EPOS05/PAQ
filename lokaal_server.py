#!/usr/bin/env python3
"""Draait de Prisma Audio QR-site lokaal op je eigen computer, zodat je hem kunt testen.

Zet dit bestand in dezelfde map als index.html en start het (Windows: dubbelklik op start-lokaal.bat).
Er wordt niets aan de site of aan de QR-codes veranderd: dit is alleen een kleine webserver.
"""
import functools
import http.server
import mimetypes
import os
import socketserver
import sys
import threading
import urllib.parse
import webbrowser

HIER = os.path.dirname(os.path.abspath(__file__))

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/octet-stream", ".onnx")
mimetypes.add_type("text/javascript", ".js")


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Handig om echte kaartjes te testen: het adres op een kaartje is bijvoorbeeld
        #   https://epos05.github.io/PAQ/?ABC...
        # Vervang alleen het begin door http://localhost:8000 en laat "/PAQ/?ABC..." staan.
        # Bestaat die eerste map niet, dan laten we hem hier weg.
        p = urllib.parse.urlsplit(path).path
        delen = [d for d in urllib.parse.unquote(p).split("/") if d]
        if delen and (len(delen) > 1 or p.endswith("/")) and not os.path.exists(os.path.join(HIER, delen[0])):
            rest = "/" + "/".join(delen[1:])
            if p.endswith("/") and len(delen) > 1:
                rest += "/"
            path = rest
        return super().translate_path(path)

    def end_headers(self):
        # Pagina en scripts nooit onthouden, zodat een wijziging direct zichtbaar is na verversen.
        kaal = urllib.parse.urlsplit(self.path).path
        if kaal.endswith(("/", ".html", ".js")):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    if not os.path.exists(os.path.join(HIER, "index.html")):
        print("Ik vind index.html niet naast dit bestand. Zet lokaal_server.py in de projectmap.")
        sys.exit(1)
    handler = functools.partial(Handler, directory=HIER)
    server = None
    for poort in range(8000, 8011):
        try:
            server = Server(("127.0.0.1", poort), handler)   # alleen bereikbaar vanaf deze computer
            break
        except OSError:
            continue
    if server is None:
        print("Geen vrije poort gevonden (8000-8010). Sluit een ander programma en probeer opnieuw.")
        sys.exit(1)
    url = "http://localhost:%d/" % poort
    print("")
    print("  Prisma Audio QR draait op:  " + url)
    print("  Stoppen: sluit dit venster of druk op Ctrl+C.")
    print("")
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Gestopt.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
