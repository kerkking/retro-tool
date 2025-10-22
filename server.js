const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'));
    }
  }
});

// In-memory storage
const sessions = new Map();
const sseClients = new Map(); // sessionId -> Set of response objects

// Helper function to generate session ID
function generateSessionId() {
  return Math.random().toString(36).substring(2, 10);
}

// Helper function to broadcast to all clients in a session
function broadcastToSession(sessionId, data) {
  const clients = sseClients.get(sessionId);
  if (clients) {
    const message = `data: ${JSON.stringify(data)}\n\n`;
    clients.forEach(client => {
      try {
        client.write(message);
      } catch (err) {
        console.error('Error broadcasting to client:', err);
      }
    });
  }
}

// API Routes

// Create a new session
app.post('/api/session', upload.single('image'), (req, res) => {
  const sessionId = generateSessionId();
  const sessionData = {
    id: sessionId,
    masterName: req.body.masterName || 'Scrum Master',
    password: req.body.sessionPassword || null, // Store password (null if not set)
    imagePath: req.file ? `/uploads/${req.file.filename}` : null,
    annotations: [],
    participants: [],
    createdAt: new Date().toISOString()
  };

  sessions.set(sessionId, sessionData);
  sseClients.set(sessionId, new Set());

  res.json({
    success: true,
    sessionId: sessionId,
    session: sessionData
  });
});

// Get session details
app.get('/api/session/:sessionId', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  // Don't send the password to the client, but indicate if password is required
  const sessionResponse = {
    ...session,
    password: undefined, // Don't expose password
    hasPassword: !!session.password // Indicate if password is required
  };

  res.json({ success: true, session: sessionResponse });
});

// Join a session
app.post('/api/session/:sessionId/join', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  const { userName, password } = req.body;
  if (!userName) {
    return res.status(400).json({ success: false, error: 'Username is required' });
  }

  // Validate password if session has one
  if (session.password) {
    if (!password) {
      return res.status(401).json({ success: false, error: 'Password required' });
    }
    if (password !== session.password) {
      return res.status(401).json({ success: false, error: 'Incorrect password' });
    }
  }

  const participant = {
    id: Date.now().toString(),
    name: userName,
    joinedAt: new Date().toISOString()
  };

  session.participants.push(participant);

  // Broadcast participant joined
  broadcastToSession(req.params.sessionId, {
    type: 'participant-joined',
    participant
  });

  res.json({
    success: true,
    participant,
    session
  });
});

// Add annotation (note or emoji)
app.post('/api/session/:sessionId/annotation', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  const { x, y, type, content, userName, userId } = req.body;

  if (x === undefined || y === undefined || !type || !content || !userName) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  const annotation = {
    id: Date.now().toString() + Math.random().toString(36).substring(2, 9),
    x: parseFloat(x),
    y: parseFloat(y),
    type, // 'note' or 'emoji'
    content,
    userName,
    userId,
    createdAt: new Date().toISOString()
  };

  session.annotations.push(annotation);

  // Broadcast new annotation
  broadcastToSession(req.params.sessionId, {
    type: 'annotation-added',
    annotation
  });

  res.json({ success: true, annotation });
});

// Update annotation position
app.put('/api/session/:sessionId/annotation/:annotationId', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  const annotation = session.annotations.find(a => a.id === req.params.annotationId);
  if (!annotation) {
    return res.status(404).json({ success: false, error: 'Annotation not found' });
  }

  const { x, y } = req.body;
  if (x === undefined || y === undefined) {
    return res.status(400).json({ success: false, error: 'Missing x or y coordinates' });
  }

  // Update position
  annotation.x = parseFloat(x);
  annotation.y = parseFloat(y);

  // Broadcast annotation moved
  broadcastToSession(req.params.sessionId, {
    type: 'annotation-moved',
    annotationId: req.params.annotationId,
    x: annotation.x,
    y: annotation.y
  });

  res.json({ success: true, annotation });
});

// Delete annotation
app.delete('/api/session/:sessionId/annotation/:annotationId', (req, res) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  const index = session.annotations.findIndex(a => a.id === req.params.annotationId);
  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Annotation not found' });
  }

  session.annotations.splice(index, 1);

  // Broadcast annotation deleted
  broadcastToSession(req.params.sessionId, {
    type: 'annotation-deleted',
    annotationId: req.params.annotationId
  });

  res.json({ success: true });
});

// SSE endpoint for real-time updates
app.get('/api/session/:sessionId/events', (req, res) => {
  const sessionId = req.params.sessionId;
  const session = sessions.get(sessionId);

  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }

  // Set headers for SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Add this client to the session's SSE clients
  if (!sseClients.has(sessionId)) {
    sseClients.set(sessionId, new Set());
  }
  sseClients.get(sessionId).add(res);

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'connected', message: 'Connected to session' })}\n\n`);

  // Remove client on disconnect
  req.on('close', () => {
    const clients = sseClients.get(sessionId);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) {
        sseClients.delete(sessionId);
      }
    }
  });
});

// Serve HTML pages
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Only match session IDs (alphanumeric), not file extensions
app.get('/session/:sessionId([a-zA-Z0-9]+)', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'session.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Retro Tool server running on http://localhost:${PORT}`);
});
