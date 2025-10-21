# Retro Tool - Agile Retrospective Collaboration Tool

A simple web-based tool for agile retrospectives where teams can collaboratively annotate images with notes and emojis in real-time.

## Features

- **Image Upload**: Scrum masters can upload timeline images or retrospective templates
- **Real-time Collaboration**: Multiple users can join sessions and see updates instantly
- **Interactive Annotations**: Pin notes and emojis directly onto the image
- **Note Management**: Click on annotations to view full details and delete your own notes
- **No Authentication**: Simple name-based joining for quick sessions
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
2. Enter your name
3. Upload a retrospective image (timeline, template, etc.)
4. Click "Create Session"
5. Share the generated session link with your team members
6. Click "Open Session" to join the session yourself

### For Team Members (Joining a Session)

1. Click on the session link shared by the scrum master
2. Enter your name
3. Click "Join Session"

### Adding Annotations

**To add a note:**
1. Click the "Add Note" button
2. Click anywhere on the image
3. Type your note in the prompt
4. The note will appear as a yellow sticky note

**To add an emoji:**
1. Click the "Add Emoji" button
2. Select an emoji from the picker
3. Click anywhere on the image
4. The emoji will appear at that location

### Viewing and Managing Annotations

- **View details**: Click on any annotation to see the full content, author, and timestamp
- **Delete**: You can only delete your own annotations by clicking the "Delete" button in the detail view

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

- `POST /api/session` - Create a new session (with image upload)
- `GET /api/session/:sessionId` - Get session details
- `POST /api/session/:sessionId/join` - Join a session
- `POST /api/session/:sessionId/annotation` - Add an annotation
- `DELETE /api/session/:sessionId/annotation/:annotationId` - Delete an annotation
- `GET /api/session/:sessionId/events` - SSE endpoint for real-time updates

## Notes

- Sessions are stored in memory and will be lost when the server restarts
- Uploaded images are saved to the `uploads/` directory
- The application uses Server-Sent Events for one-way real-time communication from server to clients
- No authentication is required - users simply enter their name to join

## Future Enhancements

Potential improvements for the future:
- Persistent storage (database)
- Session expiration and cleanup
- Export retro results as PDF or image
- More annotation types (arrows, shapes, colors)
- Session passwords for privacy
- Mobile-responsive improvements

## License

MIT
