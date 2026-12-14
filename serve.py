from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
import mimetypes, sys
ROOT=Path(__file__).parent/"web"
PORT=int(sys.argv[1]) if len(sys.argv)>1 else 8743
assert PORT in (8743,8753,8763,8793)
UP='http://127.0.0.1:'+str(PORT-1)
HOST='127.0.0.1:'+str(PORT)
OVERRIDES={'/vision.js','/input.js','/patient.js','/studio.js','/board.js','/patient.css','/care.html','/care.js','/care.css','/ward.html'}
class Handler(BaseHTTPRequestHandler):
    def do_GET(self): self.handle_req()
    def do_POST(self): self.handle_req()
    def handle_req(self):
        if self.headers.get('Host')!=HOST:
            self.send_error(403);return
        origin=self.headers.get('Origin')
        if origin and origin!='http://'+HOST:
            self.send_error(403);return
        path=urlsplit(self.path).path
        if self.command=='GET' and path in OVERRIDES and (ROOT/path[1:]).is_file():
            raw=(ROOT/path[1:]).read_bytes()
            self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(path)[0] or 'application/octet-stream')
            self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw);return
        if not self.path.startswith('/') or self.path.startswith('//'):
            self.send_error(400);return
        headers={k:v for k,v in self.headers.items() if k.lower() not in ('host','connection','accept-encoding','origin','referer','content-length')}
        if origin:headers['Origin']=UP
        if self.headers.get('Referer'):headers['Referer']=self.headers['Referer'].replace('http://'+HOST,UP,1)
        body=None
        if self.command=='POST':
            n=int(self.headers.get('Content-Length','0'))
            if n>1000000:self.send_error(413);return
            body=self.rfile.read(n)
        try:
            r=urlopen(Request(UP+self.path,data=body,headers=headers,method=self.command),timeout=10)
        except HTTPError as e:r=e
        except URLError:
            self.send_error(503,'Start original NAYAN host on port 8742');return
        with r:
            raw=r.read()
            self.send_response(r.status)
            for k,v in r.headers.items():
                if k.lower() not in ('server','date','connection','transfer-encoding','content-length','cache-control'):self.send_header(k,v)
            self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.end_headers()
            try:self.wfile.write(raw)
            except (BrokenPipeError,ConnectionResetError):pass
    def log_message(self,*args):pass
if __name__=='__main__':
    print('NAYAN Scan running on http://'+HOST,flush=True)
    ThreadingHTTPServer(('127.0.0.1',PORT),Handler).serve_forever()
