import http.server
import ssl
import os

# --- Configuration ---
HOST = 'localhost'
PORT = 8000
DIRECTORY = '.'  # Serve files from the current directory
CERT_FILE = 'server.crt'  # Your certificate file
KEY_FILE = 'server.key'   # Your private key file

# --- Check for SSL certificate and key files ---
if not os.path.exists(CERT_FILE) or not os.path.exists(KEY_FILE):
    print(f"[ERROR] SSL certificate '{CERT_FILE}' or key '{KEY_FILE}' not found.")
    print("You can generate them using OpenSSL with this command:\n")
    print(f"openssl req -x509 -newkey rsa:2048 -keyout {KEY_FILE} -out {CERT_FILE} -days 365 -nodes")
    print("\nUse 'localhost' as the Common Name when prompted.")
    exit(1)

# --- Custom HTTPS Request Handler ---
class SimpleHTTPSServer(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        # Enable CORS (optional for development)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        # Handle preflight CORS requests
        self.send_response(200)
        self.end_headers()

# --- Server Start ---
def run_server():
    server_address = (HOST, PORT)
    httpd = http.server.HTTPServer(server_address, SimpleHTTPSServer)

    try:
        # Setup SSL
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(certfile=CERT_FILE, keyfile=KEY_FILE)

        httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
        print(f"[INFO] Serving HTTPS on https://{HOST}:{PORT} (Directory: '{DIRECTORY}')")
        httpd.serve_forever()
    except ssl.SSLError as e:
        print(f"[SSL ERROR] {e}")
        print("Make sure the key and cert are valid and not password-protected.")
        print("To remove a passphrase: openssl rsa -in server.key -out server.key")
    except Exception as e:
        print(f"[ERROR] {e}")
    finally:
        httpd.server_close()
        print("[INFO] Server stopped.")

if __name__ == "__main__":
    run_server()


