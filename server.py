#!/usr/bin/env python3
"""
Life in Days - Backend Server
Handles SQLite database persistence to filesystem
"""

from http.server import HTTPServer, SimpleHTTPRequestHandler
import json
import os
import sqlite3
from urllib.parse import urlparse, parse_qs
from datetime import datetime

DB_FILE = 'life_in_days.sqlite'
PORT = 8080

class LifeInDaysHandler(SimpleHTTPRequestHandler):
    
    def do_GET(self):
        parsed = urlparse(self.path)
        
        if parsed.path == '/api/database':
            self.handle_get_database()
        elif parsed.path == '/api/settings':
            self.handle_get_settings()
        elif parsed.path == '/api/marked-days':
            self.handle_get_marked_days()
        else:
            # Serve static files
            super().do_GET()
    
    def do_POST(self):
        parsed = urlparse(self.path)
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b''
        
        if parsed.path == '/api/settings':
            self.handle_save_settings(body)
        elif parsed.path == '/api/marked-day':
            self.handle_save_marked_day(body)
        elif parsed.path == '/api/import':
            self.handle_import_database(body)
        else:
            self.send_error(404, 'Not Found')
    
    def do_DELETE(self):
        parsed = urlparse(self.path)
        
        if parsed.path.startswith('/api/marked-day/'):
            date_key = parsed.path.split('/')[-1]
            self.handle_delete_marked_day(date_key)
        else:
            self.send_error(404, 'Not Found')
    
    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
    
    def send_binary(self, data, filename):
        self.send_response(200)
        self.send_header('Content-Type', 'application/x-sqlite3')
        self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(data)
    
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
    
    def handle_get_database(self):
        """Return the raw SQLite database file for export"""
        if os.path.exists(DB_FILE):
            with open(DB_FILE, 'rb') as f:
                data = f.read()
            self.send_binary(data, DB_FILE)
        else:
            self.send_json({'error': 'Database not found'}, 404)
    
    def handle_get_settings(self):
        """Get all settings from database"""
        init_database()
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('SELECT key, value FROM settings')
        rows = cursor.fetchall()
        conn.close()
        
        settings = {row[0]: row[1] for row in rows}
        self.send_json(settings)
    
    def handle_get_marked_days(self):
        """Get all marked days from database"""
        init_database()
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute('SELECT date, note, color, created_at, updated_at FROM marked_days')
        rows = cursor.fetchall()
        conn.close()
        
        marked_days = {}
        for row in rows:
            marked_days[row[0]] = {
                'date': row[0],
                'note': row[1],
                'color': row[2],
                'created_at': row[3],
                'updated_at': row[4]
            }
        self.send_json(marked_days)
    
    def handle_save_settings(self, body):
        """Save settings to database"""
        try:
            data = json.loads(body)
            init_database()
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            for key, value in data.items():
                cursor.execute(
                    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
                    (key, str(value))
                )
            
            conn.commit()
            conn.close()
            
            print(f"[{datetime.now().strftime('%H:%M:%S')}] Settings saved to {DB_FILE}")
            self.send_json({'success': True, 'message': 'Settings saved'})
        except Exception as e:
            self.send_json({'error': str(e)}, 500)
    
    def handle_save_marked_day(self, body):
        """Save a marked day to database"""
        try:
            data = json.loads(body)
            init_database()
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            now = datetime.now().isoformat()
            
            # Check if exists for created_at
            cursor.execute('SELECT created_at FROM marked_days WHERE date = ?', (data['date'],))
            existing = cursor.fetchone()
            created_at = existing[0] if existing else now
            
            cursor.execute('''
                INSERT OR REPLACE INTO marked_days (date, note, color, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
            ''', (data['date'], data.get('note', ''), data.get('color', '#ff6b6b'), created_at, now))
            
            conn.commit()
            conn.close()
            
            print(f"[{datetime.now().strftime('%H:%M:%S')}] Marked day saved: {data['date']} -> {DB_FILE}")
            self.send_json({'success': True, 'message': 'Marked day saved'})
        except Exception as e:
            self.send_json({'error': str(e)}, 500)
    
    def handle_delete_marked_day(self, date_key):
        """Delete a marked day from database"""
        try:
            init_database()
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            cursor.execute('DELETE FROM marked_days WHERE date = ?', (date_key,))
            conn.commit()
            conn.close()
            
            print(f"[{datetime.now().strftime('%H:%M:%S')}] Marked day deleted: {date_key} -> {DB_FILE}")
            self.send_json({'success': True, 'message': 'Marked day deleted'})
        except Exception as e:
            self.send_json({'error': str(e)}, 500)
    
    def handle_import_database(self, body):
        """Import a database file"""
        try:
            # Write the uploaded database file
            with open(DB_FILE, 'wb') as f:
                f.write(body)
            
            # Verify it's a valid SQLite database
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = cursor.fetchall()
            conn.close()
            
            print(f"[{datetime.now().strftime('%H:%M:%S')}] Database imported: {DB_FILE}")
            self.send_json({'success': True, 'message': 'Database imported', 'tables': [t[0] for t in tables]})
        except Exception as e:
            self.send_json({'error': str(e)}, 500)


def init_database():
    """Initialize the database with required tables"""
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS marked_days (
            date TEXT PRIMARY KEY,
            note TEXT,
            color TEXT,
            created_at TEXT,
            updated_at TEXT
        )
    ''')
    
    conn.commit()
    conn.close()


def main():
    # Change to the script's directory
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    
    # Initialize database
    init_database()
    print(f"Database initialized: {os.path.abspath(DB_FILE)}")
    
    # Start server
    server = HTTPServer(('', PORT), LifeInDaysHandler)
    print(f"Server running at http://localhost:{PORT}")
    print("Press Ctrl+C to stop")
    
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped")
        server.shutdown()


if __name__ == '__main__':
    main()
