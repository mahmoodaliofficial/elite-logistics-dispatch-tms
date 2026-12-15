import os
import sys
import http.server
import socketserver
import urllib.parse
import webbrowser
import socket

PORT = 4173
if getattr(sys, 'frozen', False):
    BASE_DIR = getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'

class EliteTMSHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        super().end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path == '/api/network-ip':
            lan_ip = get_lan_ip()
            body = ('{"ip":"' + lan_ip + '","port":' + str(PORT) + '}').encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if path == '' or path == '/' or path == '/index':
            self.path = '/index.html'
            if parsed.query:
                self.path += '?' + parsed.query
        return super().do_GET()

    def log_message(self, format, *args):
        pass

def is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('127.0.0.1', port)) == 0

def check_alive(port):
    import urllib.request
    try:
        req = urllib.request.urlopen(f'http://127.0.0.1:{port}/index.html', timeout=1.5)
        return req.status == 200
    except Exception:
        return False

def open_app_window(port):
    import subprocess
    url = f"http://localhost:{port}/index.html"
    edge_paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
    ]
    edge_exe = None
    for ep in edge_paths:
        if os.path.exists(ep):
            edge_exe = ep
            break

    if edge_exe:
        try:
            subprocess.Popen([edge_exe, f"--app={url}", "--window-size=1440,900", "--window-position=40,20"])
            return
        except Exception:
            pass
    
    webbrowser.open(url)

if __name__ == '__main__':
    os.chdir(BASE_DIR)
    
    if is_port_in_use(PORT):
        if check_alive(PORT):
            open_app_window(PORT)
            sys.exit(0)
    
    socketserver.TCPServer.allow_reuse_address = True
    try:
        with socketserver.TCPServer(('0.0.0.0', PORT), EliteTMSHandler) as httpd:
            open_app_window(PORT)
            httpd.serve_forever()
    except Exception:
        ALT_PORT = 4174
        if is_port_in_use(ALT_PORT) and check_alive(ALT_PORT):
            open_app_window(ALT_PORT)
            sys.exit(0)
        try:
            with socketserver.TCPServer(('0.0.0.0', ALT_PORT), EliteTMSHandler) as httpd:
                open_app_window(ALT_PORT)
                httpd.serve_forever()
        except Exception:
            # Universal fallback: open file directly
            open_app_window(PORT)
