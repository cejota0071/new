from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager, jwt_required, create_access_token, get_jwt_identity
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timedelta
import os
import json
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__, static_folder='../')
CORS(app)

# Configuration
app.config['SECRET_KEY'] = 'your-secret-key-change-in-production'
app.config['JWT_SECRET_KEY'] = 'jwt-secret-key-change-in-production'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///calendar.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Initialize extensions
jwt = JWTManager(app)
db = SQLAlchemy(app)

# Database Models
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    system_state = db.Column(db.Text, default=json.dumps({
        'a': 12.5,
        'delta': 0.9,
        'lastDecision': 'consolidation',
        'lastUpdate': datetime.utcnow().strftime('%Y-%m-%d')
    }))

class CalendarEvent(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    date = db.Column(db.Date, nullable=False)
    type = db.Column(db.String(20), nullable=False)  # expansion, consolidation, neutral
    title = db.Column(db.String(200), nullable=False)
    duration = db.Column(db.Integer, nullable=False)  # hours
    impact = db.Column(db.Float, default=0.0)
    description = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class SystemHistory(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    cycle = db.Column(db.Integer, nullable=False)
    initial_a = db.Column(db.Float, nullable=False)
    delta = db.Column(db.Float, nullable=False)
    greg = db.Column(db.Float, nullable=False)
    decision = db.Column(db.String(20), nullable=False)
    final_a = db.Column(db.Float, nullable=False)
    date = db.Column(db.DateTime, default=datetime.utcnow)

# Create database tables
with app.app_context():
    db.create_all()

# Routes
@app.route('/')
def serve_landing():
    return send_from_directory('../', 'landinpage.html')

@app.route('/app')
def serve_app():
    return send_from_directory('../', 'index.html')

@app.route('/system')
def serve_system():
    return send_from_directory('../', 'calendario.html')

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()

    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Email already registered'}), 400

    if User.query.filter_by(username=data['username']).first():
        return jsonify({'error': 'Username already taken'}), 400

    hashed_password = generate_password_hash(data['password'])
    new_user = User(
        username=data['username'],
        email=data['email'],
        password_hash=hashed_password
    )

    db.session.add(new_user)
    db.session.commit()

    return jsonify({'message': 'User registered successfully'}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    user = User.query.filter_by(email=data['email']).first()

    if user and check_password_hash(user.password_hash, data['password']):
        access_token = create_access_token(identity=user.id, expires_delta=timedelta(days=7))
        return jsonify({
            'access_token': access_token,
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email
            }
        }), 200

    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/api/system-state', methods=['GET', 'POST'])
@jwt_required()
def system_state():
    user_id = get_jwt_identity()

    if request.method == 'GET':
        user = User.query.get(user_id)
        if not user:
            return jsonify({'error': 'User not found'}), 404

        system_data = json.loads(user.system_state)
        return jsonify(system_data), 200

    elif request.method == 'POST':
        data = request.get_json()
        user = User.query.get(user_id)
        if not user:
            return jsonify({'error': 'User not found'}), 404

        user.system_state = json.dumps(data)
        db.session.commit()

        return jsonify({'message': 'System state updated'}), 200

@app.route('/api/events', methods=['GET', 'POST'])
@jwt_required()
def events():
    user_id = get_jwt_identity()

    if request.method == 'GET':
        month = request.args.get('month')
        year = request.args.get('year')

        query = CalendarEvent.query.filter_by(user_id=user_id)

        if month and year:
            start_date = datetime(int(year), int(month), 1)
            if int(month) == 12:
                end_date = datetime(int(year) + 1, 1, 1)
            else:
                end_date = datetime(int(year), int(month) + 1, 1)

            query = query.filter(CalendarEvent.date >= start_date.date(), CalendarEvent.date < end_date.date())

        events = query.all()
        events_data = [{
            'id': event.id,
            'date': event.date.isoformat(),
            'type': event.type,
            'title': event.title,
            'duration': event.duration,
            'impact': event.impact,
            'description': event.description,
            'createdAt': event.created_at.isoformat()
        } for event in events]

        return jsonify(events_data), 200

    elif request.method == 'POST':
        data = request.get_json()

        new_event = CalendarEvent(
            user_id=user_id,
            date=datetime.fromisoformat(data['date']).date(),
            type=data['type'],
            title=data['title'],
            duration=data['duration'],
            impact=data.get('impact', 0.0),
            description=data.get('description', '')
        )

        db.session.add(new_event)
        db.session.commit()

        return jsonify({
            'id': new_event.id,
            'message': 'Event created successfully'
        }), 201

@app.route('/api/events/<int:event_id>', methods=['PUT', 'DELETE'])
@jwt_required()
def event_detail(event_id):
    user_id = get_jwt_identity()
    event = CalendarEvent.query.filter_by(id=event_id, user_id=user_id).first()

    if not event:
        return jsonify({'error': 'Event not found'}), 404

    if request.method == 'PUT':
        data = request.get_json()
        event.date = datetime.fromisoformat(data['date']).date()
        event.type = data['type']
        event.title = data['title']
        event.duration = data['duration']
        event.impact = data.get('impact', 0.0)
        event.description = data.get('description', '')

        db.session.commit()
        return jsonify({'message': 'Event updated successfully'}), 200

    elif request.method == 'DELETE':
        db.session.delete(event)
        db.session.commit()
        return jsonify({'message': 'Event deleted successfully'}), 200

@app.route('/api/history', methods=['GET', 'POST'])
@jwt_required()
def history():
    user_id = get_jwt_identity()

    if request.method == 'GET':
        history_entries = SystemHistory.query.filter_by(user_id=user_id).order_by(SystemHistory.cycle.desc()).limit(20).all()

        history_data = [{
            'cycle': entry.cycle,
            'initialA': entry.initial_a,
            'delta': entry.delta,
            'greg': entry.greg,
            'decision': entry.decision,
            'finalA': entry.final_a,
            'date': entry.date.strftime('%d/%m/%Y')
        } for entry in history_entries]

        return jsonify(history_data), 200

    elif request.method == 'POST':
        data = request.get_json()
        user = User.query.get(user_id)
        if not user:
            return jsonify({'error': 'User not found'}), 404

        # Get next cycle number
        last_entry = SystemHistory.query.filter_by(user_id=user_id).order_by(SystemHistory.cycle.desc()).first()
        next_cycle = (last_entry.cycle + 1) if last_entry else 1

        new_entry = SystemHistory(
            user_id=user_id,
            cycle=next_cycle,
            initial_a=data['initialA'],
            delta=data['delta'],
            greg=data['greg'],
            decision=data['decision'],
            final_a=data['finalA']
        )

        db.session.add(new_entry)
        db.session.commit()

        return jsonify({'message': 'History entry added', 'id': new_entry.id}), 201

@app.route('/api/calculate-greg', methods=['POST'])
@jwt_required()
def calculate_greg():
    data = request.get_json()
    a = data.get('a', 0)
    delta = data.get('delta', 1)

    if a == 0:
        greg = 81 / delta
    else:
        numerator = 81 - (a ** 2)
        greg = numerator / (delta * a)

    return jsonify({'greg': greg}), 200

@app.route('/api/analytics', methods=['GET'])
@jwt_required()
def analytics():
    user_id = get_jwt_identity()

    # Get events for current month
    now = datetime.utcnow()
    start_of_month = datetime(now.year, now.month, 1)
    end_of_month = datetime(now.year, now.month + 1, 1) if now.month < 12 else datetime(now.year + 1, 1, 1)

    events = CalendarEvent.query.filter(
        CalendarEvent.user_id == user_id,
        CalendarEvent.date >= start_of_month.date(),
        CalendarEvent.date < end_of_month.date()
    ).all()

    # Calculate analytics
    total_events = len(events)
    expansion_count = sum(1 for e in events if e.type == 'expansion')
    consolidation_count = sum(1 for e in events if e.type == 'consolidation')
    neutral_count = sum(1 for e in events if e.type == 'neutral')

    total_impact = sum(e.impact for e in events)
    avg_impact = total_impact / total_events if total_events > 0 else 0

    total_hours = sum(e.duration for e in events)

    analytics_data = {
        'totalEvents': total_events,
        'expansionCount': expansion_count,
        'consolidationCount': consolidation_count,
        'neutralCount': neutral_count,
        'totalImpact': total_impact,
        'averageImpact': avg_impact,
        'totalHours': total_hours,
        'expansionRatio': expansion_count / total_events if total_events > 0 else 0
    }

    return jsonify(analytics_data), 200

# ENDPOINT: Health Check
@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok', 'timestamp': datetime.now().isoformat()})

# ENDPOINT: Eventos Próximos (para notificações)
@app.route('/api/eventos/proximos', methods=['GET'])
@jwt_required()
def eventos_proximos():
    """Retorna eventos nas próximas 24 horas"""
    try:
        usuario_id = get_jwt_identity()
        agora = datetime.now()
        amanha = agora + timedelta(days=1)

        eventos = CalendarEvent.query.filter(
            CalendarEvent.user_id == usuario_id,
            CalendarEvent.date >= agora,
            CalendarEvent.date <= amanha
        ).all()

        return jsonify([{
            'id': e.id,
            'title': e.title,
            'date': e.date.isoformat(),
            'description': e.description
        } for e in eventos])

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ENDPOINT: Registrar Notificação Enviada
@app.route('/api/notificacoes/registrar', methods=['POST'])
@jwt_required()
def registrar_notificacao():
    """Registra que uma notificação foi enviada"""
    try:
        data = request.json
        evento_id = data.get('evento_id')
        tipo = data.get('tipo', 'enviada')

        # Aqui você pode salvar no banco de dados se quiser rastrear
        # Por enquanto, apenas retornamos sucesso

        return jsonify({
            'success': True,
            'evento_id': evento_id,
            'timestamp': datetime.now().isoformat()
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
