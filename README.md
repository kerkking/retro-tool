# Retro Tool - Agile Retrospective Collaboration Tool

A simple web-based tool for agile retrospectives where teams can collaboratively annotate images with notes and emojis in real-time.

## Features

- **Image Upload**: Scrum masters can upload timeline images or retrospective templates
- **Password Protection**: Optional session passwords for privacy
- **Real-time Collaboration**: Multiple users can join sessions and see updates instantly via Server-Sent Events
- **Multiple Annotation Types**:
  - 📝 Regular notes (yellow)
  - 🌟 Kudos (green)
  - 💡 Lessons learnt (orange)
  - 😊 Emojis (14 different emojis to choose from)
- **Draggable Annotations**: Move your own annotations around the image
- **Move Tool**: Dedicated move mode to prevent accidental annotation creation
- **Undo Functionality**: Undo your last annotation with Ctrl+Z or the Undo button
- **Export to Image**: Download the annotated image as PNG with all annotations rendered
- **Note Management**: Click on annotations to view full details and delete your own notes
- **Simple Joining**: No authentication required - just enter your name
- **In-memory Storage**: Lightweight, no database required

## Getting Started

### Installation

```bash
npm install
```

### Running the Server

```bash
npm start
```

The server will start on `http://localhost:3000`

## How to Use

### For Scrum Masters (Creating a Session)

1. Open `http://localhost:3000` in your browser
2. Enter your name as the Scrum Master
3. (Optional) Set a session password for privacy
4. Upload a retrospective image (timeline, template, etc.)
5. Click "Create Session"
6. Share the generated session link with your team members
7. Click "Open Session" to join the session yourself

### For Team Members (Joining a Session)

1. Click on the session link shared by the scrum master
2. Enter your name
3. Enter the session password (if required)
4. Click "Join Session"

### Using the Annotation Tools

The toolbar provides several tools for interacting with the image:

**Move Mode (default):**
- Click the "🖐️ Move" button to enable move mode
- In this mode, clicking the image does nothing - use it when you just want to view
- You can also drag your own annotations to reposition them

**Adding a Regular Note:**
1. Click the "📝 Add Note" button
2. Click anywhere on the image
3. Type your note in the prompt
4. A yellow sticky note will appear at that location

**Adding Kudos:**
1. Click the "🌟 Add Kudos" button
2. Click anywhere on the image
3. Type your kudos message
4. A green note will appear to recognize team achievements

**Adding a Lesson Learnt:**
1. Click the "💡 Lesson Learnt" button
2. Click anywhere on the image
3. Type the lesson
4. An orange note will appear to document learnings

**Adding an Emoji:**
1. Click the "😊 Add Emoji" button
2. Select an emoji from the picker (14 options available)
3. Click anywhere on the image
4. The emoji will appear at that location

**Moving Annotations:**
- You can only move your own annotations
- Click and drag any annotation you created to reposition it
- The position updates in real-time for all users

**Undo:**
- Click the "↶ Undo" button or press Ctrl+Z (Cmd+Z on Mac)
- This will remove your most recent annotation
- You can only undo your own annotations

**Export Image:**
- Click the "💾 Export Image" button
- Downloads a PNG file with the image and all annotations rendered
- Useful for documentation and records

### Viewing and Managing Annotations

- **View details**: Click on any annotation to see the full content, author, and timestamp
- **Delete**: In the detail view, you can delete your own annotations with the "Delete" button

## Technology Stack

- **Backend**: Node.js + Express
- **Real-time Updates**: Server-Sent Events (SSE)
- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **File Upload**: Multer
- **Storage**: In-memory (sessions are lost on server restart)

## Project Structure

```
retro-tool/
├── server.js           # Express server with API endpoints and SSE
├── package.json        # Node.js dependencies
├── public/
│   ├── index.html      # Scrum master page (create session)
│   ├── session.html    # Session page (join and annotate)
│   ├── session.js      # Client-side JavaScript for sessions
│   └── styles.css      # Styling
└── uploads/            # Uploaded images (created automatically)
```

## API Endpoints

- `POST /api/session` - Create a new session (with image upload and optional password)
- `GET /api/session/:sessionId` - Get session details
- `POST /api/session/:sessionId/join` - Join a session (with password validation)
- `POST /api/session/:sessionId/annotation` - Add an annotation (note, kudos, lesson, or emoji)
- `PUT /api/session/:sessionId/annotation/:annotationId` - Update annotation position (for dragging)
- `DELETE /api/session/:sessionId/annotation/:annotationId` - Delete an annotation
- `GET /api/session/:sessionId/events` - SSE endpoint for real-time updates

## Notes

- Sessions are stored in memory and will be lost when the server restarts
- Uploaded images are saved to the `uploads/` directory
- The application uses Server-Sent Events for one-way real-time communication from server to clients
- No authentication is required - users simply enter their name to join

## Deployment to Production

### Railway (Recommended)

Railway is the recommended platform for deploying this app because it supports:
- Server-Sent Events (SSE) with persistent connections
- File storage for uploaded images
- Easy deployment from GitHub

**Deployment Steps:**

1. Sign up at https://railway.app
2. Click "New Project" → "Deploy from GitHub repo"
3. Select the `kerkking/retro-tool` repository
4. Railway will auto-detect the Node.js app and deploy it
5. The app will be assigned a public URL

**Important Notes:**
- Railway provides persistent storage by default
- The PORT environment variable is automatically set
- Sessions are still in-memory and will reset on redeploy

### Other Deployment Options

- **Heroku**: Similar to Railway, supports SSE
- **DigitalOcean App Platform**: Good for Node.js apps with persistent connections
- **Render**: Free tier available, supports SSE

### Not Recommended:
- **Vercel/Netlify**: Serverless platforms don't work well with SSE and file uploads

## Future Enhancements

Potential improvements for the future:
- Persistent storage with database (PostgreSQL, MongoDB)
- Session expiration and cleanup
- Export as PDF with session summary
- More annotation types (arrows, shapes, freehand drawing)
- Video call integration
- Session templates library
- Mobile app version

## License

MIT
