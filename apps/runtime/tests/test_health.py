import json,threading,urllib.request
from http.server import ThreadingHTTPServer
from runtime.__main__ import RuntimeHandler
def test_health_contract():
 server=ThreadingHTTPServer(("127.0.0.1",0),RuntimeHandler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
 try:
  with urllib.request.urlopen(f"http://127.0.0.1:{server.server_port}/health") as response:payload=json.loads(response.read())
  assert payload["status"]=="ok" and payload["service"]=="ai-content-studio-runtime" and payload["contractVersion"]=="1.0.0" and isinstance(payload["processId"],int)
 finally:server.shutdown();server.server_close();thread.join(timeout=2)
def test_unknown_route_returns_404():
 server=ThreadingHTTPServer(("127.0.0.1",0),RuntimeHandler);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
 try:
  try:urllib.request.urlopen(f"http://127.0.0.1:{server.server_port}/unknown");assert False,"expected HTTP 404"
  except Exception as error:assert "404" in str(error)
 finally:server.shutdown();server.server_close();thread.join(timeout=2)
