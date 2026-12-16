"""Static server for the end-to-end tests: serves site/ on 127.0.0.1:<port> (argv[1]).

`python -m http.server` keeps the socket's default listen queue (5): parallel test workers opening pages at once
overflow it and the browser sees ERR_CONNECTION_RESET. Same server, longer queue.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

LISTEN_QUEUE = 128  # parallel workers x requests per page, with room


class Server(ThreadingHTTPServer):
    request_queue_size = LISTEN_QUEUE
    daemon_threads = True


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002 (stdlib signature)
        pass


def main() -> None:
    port = int(sys.argv[1])
    site = Path(__file__).resolve().parent.parent / "site"
    Server(("127.0.0.1", port), partial(QuietHandler, directory=str(site))).serve_forever()


if __name__ == "__main__":
    main()
