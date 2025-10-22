// Session state
let sessionId = null;
let currentUser = null;
let sessionData = null;
let eventSource = null;
let currentTool = 'move';
let selectedEmoji = null;
let userAnnotations = []; // Track user's own annotations for undo

// Drag state
let draggedAnnotation = null;
let dragOffset = { x: 0, y: 0 };
let isDragging = false;

// Initialize session on page load
window.addEventListener('DOMContentLoaded', async function() {
    // Extract session ID from URL
    const pathParts = window.location.pathname.split('/');
    sessionId = pathParts[pathParts.length - 1];

    if (!sessionId) {
        alert('Invalid session URL');
        window.location.href = '/';
        return;
    }

    // Check if session requires password
    try {
        const sessionResponse = await fetch(`/api/session/${sessionId}`);
        const sessionResult = await sessionResponse.json();

        if (sessionResult.success && sessionResult.session.hasPassword) {
            // Show password field if session has password
            document.getElementById('passwordGroup').style.display = 'block';
            document.getElementById('sessionPassword').required = true;
        }
    } catch (error) {
        console.error('Error checking session:', error);
    }

    // Show join modal
    document.getElementById('joinModal').style.display = 'flex';
});

// Join form submission
document.getElementById('joinForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const userName = document.getElementById('userName').value.trim();
    if (!userName) return;

    console.log('Attempting to join session:', sessionId);
    console.log('Username:', userName);

    try {
        // First, get session details
        console.log('Fetching session details...');
        const sessionResponse = await fetch(`/api/session/${sessionId}`);
        console.log('Session response status:', sessionResponse.status);

        const sessionResult = await sessionResponse.json();
        console.log('Session result:', sessionResult);

        if (!sessionResult.success) {
            alert('Session not found. Please make sure the session has been created first.');
            window.location.href = '/';
            return;
        }

        sessionData = sessionResult.session;

        // Join the session
        console.log('Joining session...');
        const password = document.getElementById('sessionPassword').value;
        const joinResponse = await fetch(`/api/session/${sessionId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName, password })
        });

        const joinResult = await joinResponse.json();
        console.log('Join result:', joinResult);

        if (joinResult.success) {
            currentUser = joinResult.participant;
            console.log('Successfully joined session as:', currentUser);
            document.getElementById('joinModal').style.display = 'none';
            initializeSession();
        } else {
            alert('Failed to join session: ' + (joinResult.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error joining session:', error);
        alert('Failed to join session. Error: ' + error.message);
    }
});

// Initialize session UI and connect to SSE
function initializeSession() {
    document.getElementById('sessionContainer').style.display = 'block';

    // Load the retro image
    const img = document.getElementById('retroImage');
    img.src = sessionData.imagePath;

    // Load existing annotations and track user's own annotations
    sessionData.annotations.forEach(annotation => {
        renderAnnotation(annotation);
        // Track if this annotation belongs to the current user
        if (currentUser && annotation.userId === currentUser.id) {
            userAnnotations.push(annotation.id);
        }
    });

    // Update participants list
    updateParticipantsList();

    // Initialize undo button state
    updateUndoButton();

    // Set up image click handler for adding annotations
    const imageContainer = document.getElementById('imageContainer');
    imageContainer.addEventListener('click', handleImageClick);

    // Connect to SSE for real-time updates
    connectToSSE();
}

// Connect to Server-Sent Events
function connectToSSE() {
    eventSource = new EventSource(`/api/session/${sessionId}/events`);

    eventSource.onmessage = function(event) {
        const data = JSON.parse(event.data);
        handleSSEMessage(data);
    };

    eventSource.onerror = function(error) {
        console.error('SSE error:', error);
        // Attempt to reconnect after 3 seconds
        setTimeout(() => {
            if (eventSource.readyState === EventSource.CLOSED) {
                connectToSSE();
            }
        }, 3000);
    };
}

// Handle SSE messages
function handleSSEMessage(data) {
    switch (data.type) {
        case 'connected':
            console.log('Connected to session');
            break;

        case 'annotation-added':
            renderAnnotation(data.annotation);
            // Add to sessionData for export
            sessionData.annotations.push(data.annotation);
            // Track user's own annotations for undo
            if (currentUser && data.annotation.userId === currentUser.id) {
                userAnnotations.push(data.annotation.id);
                updateUndoButton();
            }
            break;

        case 'annotation-deleted':
            removeAnnotation(data.annotationId);
            // Remove from sessionData
            const delIndex = sessionData.annotations.findIndex(a => a.id === data.annotationId);
            if (delIndex > -1) {
                sessionData.annotations.splice(delIndex, 1);
            }
            // Remove from user annotations if it was theirs
            const index = userAnnotations.indexOf(data.annotationId);
            if (index > -1) {
                userAnnotations.splice(index, 1);
                updateUndoButton();
            }
            break;

        case 'annotation-moved':
            moveAnnotation(data.annotationId, data.x, data.y);
            break;

        case 'participant-joined':
            if (!sessionData.participants) {
                sessionData.participants = [];
            }
            sessionData.participants.push(data.participant);
            updateParticipantsList();
            break;
    }
}

// Handle image click for adding annotations
async function handleImageClick(e) {
    // Don't add annotation if we just finished dragging
    if (isDragging) {
        isDragging = false;
        return;
    }

    // Don't add annotation if in move mode
    if (currentTool === 'move') {
        return;
    }

    // Don't add annotation if clicking on an existing annotation
    if (e.target.classList.contains('annotation')) {
        return;
    }

    const img = document.getElementById('retroImage');
    const rect = img.getBoundingClientRect();

    // Calculate relative position (percentage)
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    if (currentTool === 'note') {
        const noteText = prompt('Enter your note:');
        if (!noteText || noteText.trim() === '') return;

        await addAnnotation(x, y, 'note', noteText.trim());
    } else if (currentTool === 'kudos') {
        const kudosText = prompt('Enter kudos:');
        if (!kudosText || kudosText.trim() === '') return;

        await addAnnotation(x, y, 'kudos', kudosText.trim());
    } else if (currentTool === 'lesson') {
        const lessonText = prompt('Enter lesson learnt:');
        if (!lessonText || lessonText.trim() === '') return;

        await addAnnotation(x, y, 'lesson', lessonText.trim());
    } else if (currentTool === 'emoji' && selectedEmoji) {
        await addAnnotation(x, y, 'emoji', selectedEmoji);
    } else {
        alert('Please select an emoji first');
    }
}

// Add annotation to server
async function addAnnotation(x, y, type, content) {
    try {
        const response = await fetch(`/api/session/${sessionId}/annotation`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                x,
                y,
                type,
                content,
                userName: currentUser.name,
                userId: currentUser.id
            })
        });

        const result = await response.json();
        if (!result.success) {
            alert('Failed to add annotation: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error adding annotation:', error);
        alert('Failed to add annotation. Please try again.');
    }
}

// Render annotation on canvas
function renderAnnotation(annotation) {
    const layer = document.getElementById('annotationsLayer');

    // Check if annotation already exists
    if (document.getElementById('annotation-' + annotation.id)) {
        return;
    }

    const annotationEl = document.createElement('div');
    annotationEl.id = 'annotation-' + annotation.id;
    annotationEl.className = 'annotation';
    annotationEl.style.left = annotation.x + '%';
    annotationEl.style.top = annotation.y + '%';

    if (annotation.type === 'emoji') {
        annotationEl.innerHTML = `
            <div class="annotation-emoji" title="${annotation.userName}">
                ${annotation.content}
            </div>
        `;
    } else if (annotation.type === 'kudos') {
        annotationEl.innerHTML = `
            <div class="annotation-kudos" title="${annotation.userName}">
                <span class="note-icon">🌟</span>
                <span class="note-preview">${annotation.content.substring(0, 20)}${annotation.content.length > 20 ? '...' : ''}</span>
            </div>
        `;
    } else if (annotation.type === 'lesson') {
        annotationEl.innerHTML = `
            <div class="annotation-lesson" title="${annotation.userName}">
                <span class="note-icon">💡</span>
                <span class="note-preview">${annotation.content.substring(0, 20)}${annotation.content.length > 20 ? '...' : ''}</span>
            </div>
        `;
    } else {
        annotationEl.innerHTML = `
            <div class="annotation-note" title="${annotation.userName}">
                <span class="note-icon">📝</span>
                <span class="note-preview">${annotation.content.substring(0, 20)}${annotation.content.length > 20 ? '...' : ''}</span>
            </div>
        `;
    }

    // Add drag handlers if user owns this annotation
    if (currentUser && annotation.userId === currentUser.id) {
        annotationEl.style.cursor = 'grab';

        annotationEl.addEventListener('mousedown', function(e) {
            if (e.button !== 0) return; // Only left click
            e.stopPropagation();
            e.preventDefault();

            isDragging = false; // Reset at start
            draggedAnnotation = {
                id: annotation.id,
                element: annotationEl,
                startX: e.clientX,
                startY: e.clientY
            };

            annotationEl.style.cursor = 'grabbing';
        });
    }

    // Add click handler to view details
    annotationEl.addEventListener('click', function(e) {
        // Don't show details if we just finished dragging
        if (isDragging) {
            isDragging = false;
            return;
        }
        e.stopPropagation();
        showNoteDetails(annotation);
    });

    layer.appendChild(annotationEl);
}

// Remove annotation from canvas
function removeAnnotation(annotationId) {
    const annotationEl = document.getElementById('annotation-' + annotationId);
    if (annotationEl) {
        annotationEl.remove();
    }
}

// Show note details in modal
function showNoteDetails(annotation) {
    const noteDetails = document.getElementById('noteDetails');

    let content = '';
    if (annotation.type === 'emoji') {
        content = `
            <div class="note-detail-emoji">${annotation.content}</div>
            <p><strong>By:</strong> ${annotation.userName}</p>
            <p><strong>Added:</strong> ${new Date(annotation.createdAt).toLocaleString()}</p>
        `;
    } else if (annotation.type === 'kudos') {
        content = `
            <h3>🌟 Kudos</h3>
            <div class="note-detail-content">${annotation.content}</div>
            <p><strong>By:</strong> ${annotation.userName}</p>
            <p><strong>Added:</strong> ${new Date(annotation.createdAt).toLocaleString()}</p>
        `;
    } else if (annotation.type === 'lesson') {
        content = `
            <h3>💡 Lesson Learnt</h3>
            <div class="note-detail-content">${annotation.content}</div>
            <p><strong>By:</strong> ${annotation.userName}</p>
            <p><strong>Added:</strong> ${new Date(annotation.createdAt).toLocaleString()}</p>
        `;
    } else {
        content = `
            <h3>Note</h3>
            <div class="note-detail-content">${annotation.content}</div>
            <p><strong>By:</strong> ${annotation.userName}</p>
            <p><strong>Added:</strong> ${new Date(annotation.createdAt).toLocaleString()}</p>
        `;
    }

    // Add delete button if user owns this annotation
    if (currentUser && annotation.userId === currentUser.id) {
        content += `<button onclick="deleteAnnotation('${annotation.id}')" class="btn btn-danger">Delete</button>`;
    }

    noteDetails.innerHTML = content;
    document.getElementById('noteModal').style.display = 'flex';
}

// Close note modal
function closeNoteModal() {
    document.getElementById('noteModal').style.display = 'none';
}

// Delete annotation
async function deleteAnnotation(annotationId) {
    if (!confirm('Are you sure you want to delete this annotation?')) {
        return;
    }

    try {
        const response = await fetch(`/api/session/${sessionId}/annotation/${annotationId}`, {
            method: 'DELETE'
        });

        const result = await response.json();
        if (result.success) {
            closeNoteModal();
        } else {
            alert('Failed to delete annotation: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error deleting annotation:', error);
        alert('Failed to delete annotation. Please try again.');
    }
}

// Update participants list
function updateParticipantsList() {
    const list = document.getElementById('participantsList');
    if (!sessionData.participants || sessionData.participants.length === 0) {
        list.innerHTML = '<span>No participants yet</span>';
        return;
    }

    const participantNames = sessionData.participants.map(p => p.name).join(', ');
    list.innerHTML = `<strong>Participants:</strong> ${participantNames}`;
}

// Tool selection
function setTool(tool) {
    currentTool = tool;

    // Update button states
    document.getElementById('moveBtn').classList.remove('active');
    document.getElementById('noteBtn').classList.remove('active');
    document.getElementById('kudosBtn').classList.remove('active');
    document.getElementById('lessonBtn').classList.remove('active');
    document.getElementById('emojiBtn').classList.remove('active');

    if (tool === 'move') {
        document.getElementById('moveBtn').classList.add('active');
        document.getElementById('emojiPicker').style.display = 'none';
    } else if (tool === 'note') {
        document.getElementById('noteBtn').classList.add('active');
        document.getElementById('emojiPicker').style.display = 'none';
    } else if (tool === 'kudos') {
        document.getElementById('kudosBtn').classList.add('active');
        document.getElementById('emojiPicker').style.display = 'none';
    } else if (tool === 'lesson') {
        document.getElementById('lessonBtn').classList.add('active');
        document.getElementById('emojiPicker').style.display = 'none';
    } else if (tool === 'emoji') {
        document.getElementById('emojiBtn').classList.add('active');
        document.getElementById('emojiPicker').style.display = 'flex';
    }
}

// Emoji selection
function selectEmoji(emoji) {
    selectedEmoji = emoji;
}

// Undo last annotation
async function undoLastAnnotation() {
    if (userAnnotations.length === 0) {
        alert('Nothing to undo');
        return;
    }

    // Get the last annotation ID added by this user
    const lastAnnotationId = userAnnotations[userAnnotations.length - 1];

    try {
        const response = await fetch(`/api/session/${sessionId}/annotation/${lastAnnotationId}`, {
            method: 'DELETE'
        });

        const result = await response.json();
        if (!result.success) {
            alert('Failed to undo annotation: ' + (result.error || 'Unknown error'));
        }
        // Note: The SSE message will handle removing from userAnnotations array
    } catch (error) {
        console.error('Error undoing annotation:', error);
        alert('Failed to undo annotation. Please try again.');
    }
}

// Update undo button state
function updateUndoButton() {
    const undoBtn = document.getElementById('undoBtn');
    if (undoBtn) {
        if (userAnnotations.length === 0) {
            undoBtn.disabled = true;
            undoBtn.style.opacity = '0.5';
            undoBtn.style.cursor = 'not-allowed';
        } else {
            undoBtn.disabled = false;
            undoBtn.style.opacity = '1';
            undoBtn.style.cursor = 'pointer';
        }
    }
}

// Export image with annotations
async function exportImage() {
    const img = document.getElementById('retroImage');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Set canvas size to match the image
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    // Draw the original image
    ctx.drawImage(img, 0, 0);

    // Get all annotations from session data
    const annotations = sessionData.annotations || [];
    console.log('Exporting with annotations:', annotations.length, annotations);

    // Draw each annotation
    for (const annotation of annotations) {
        // Calculate absolute position from percentage
        const x = (annotation.x / 100) * canvas.width;
        const y = (annotation.y / 100) * canvas.height;

        if (annotation.type === 'emoji') {
            // Draw emoji
            ctx.font = '48px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(annotation.content, x, y);
        } else {
            // Draw text annotation (note, kudos, lesson)
            const maxWidth = 200;
            const padding = 12;
            const lineHeight = 20;

            // Set colors based on type
            let bgColor, borderColor, textColor;
            if (annotation.type === 'kudos') {
                bgColor = '#bbf7d0';
                borderColor = '#16a34a';
                textColor = '#14532d';
            } else if (annotation.type === 'lesson') {
                bgColor = '#fed7aa';
                borderColor = '#ea580c';
                textColor = '#7c2d12';
            } else {
                bgColor = '#fef08a';
                borderColor = '#eab308';
                textColor = '#713f12';
            }

            // Wrap text
            const words = annotation.content.split(' ');
            const lines = [];
            let currentLine = '';

            ctx.font = '16px Arial';
            for (const word of words) {
                const testLine = currentLine + (currentLine ? ' ' : '') + word;
                const metrics = ctx.measureText(testLine);
                if (metrics.width > maxWidth - padding * 2 && currentLine) {
                    lines.push(currentLine);
                    currentLine = word;
                } else {
                    currentLine = testLine;
                }
            }
            if (currentLine) {
                lines.push(currentLine);
            }

            // Calculate box dimensions
            const boxWidth = maxWidth;
            const boxHeight = lines.length * lineHeight + padding * 2;

            // Draw rounded rectangle background
            const boxX = x - boxWidth / 2;
            const boxY = y - boxHeight / 2;
            const radius = 8;

            ctx.fillStyle = bgColor;
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 3;

            ctx.beginPath();
            ctx.moveTo(boxX + radius, boxY);
            ctx.lineTo(boxX + boxWidth - radius, boxY);
            ctx.quadraticCurveTo(boxX + boxWidth, boxY, boxX + boxWidth, boxY + radius);
            ctx.lineTo(boxX + boxWidth, boxY + boxHeight - radius);
            ctx.quadraticCurveTo(boxX + boxWidth, boxY + boxHeight, boxX + boxWidth - radius, boxY + boxHeight);
            ctx.lineTo(boxX + radius, boxY + boxHeight);
            ctx.quadraticCurveTo(boxX, boxY + boxHeight, boxX, boxY + boxHeight - radius);
            ctx.lineTo(boxX, boxY + radius);
            ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Draw icon
            ctx.font = '24px Arial';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            let icon = '📝';
            if (annotation.type === 'kudos') icon = '🌟';
            if (annotation.type === 'lesson') icon = '💡';
            ctx.fillText(icon, boxX + padding, boxY + padding);

            // Draw text
            ctx.font = '14px Arial';
            ctx.fillStyle = textColor;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            for (let i = 0; i < lines.length; i++) {
                ctx.fillText(lines[i], boxX + padding + 30, boxY + padding + i * lineHeight);
            }
        }
    }

    // Convert canvas to blob and download
    canvas.toBlob(function(blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
        link.download = `retro-session-${sessionId}-${timestamp}.png`;
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
    }, 'image/png');
}

// Move annotation visually (called by SSE)
function moveAnnotation(annotationId, x, y) {
    const annotationEl = document.getElementById('annotation-' + annotationId);
    if (annotationEl) {
        annotationEl.style.left = x + '%';
        annotationEl.style.top = y + '%';

        // Update in session data
        const annotation = sessionData.annotations.find(a => a.id === annotationId);
        if (annotation) {
            annotation.x = x;
            annotation.y = y;
        }
    }
}

// Update annotation position on server
async function updateAnnotationPosition(annotationId, x, y) {
    try {
        const response = await fetch(`/api/session/${sessionId}/annotation/${annotationId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ x, y })
        });

        const result = await response.json();
        if (!result.success) {
            console.error('Failed to update annotation position:', result.error);
        }
    } catch (error) {
        console.error('Error updating annotation position:', error);
    }
}

// Global mouse move handler for dragging
document.addEventListener('mousemove', function(e) {
    if (!draggedAnnotation) return;

    const img = document.getElementById('retroImage');
    const rect = img.getBoundingClientRect();

    // If mouse moved more than 5px, consider it a drag
    const dx = Math.abs(e.clientX - draggedAnnotation.startX);
    const dy = Math.abs(e.clientY - draggedAnnotation.startY);
    if (dx > 5 || dy > 5) {
        isDragging = true;
    }

    // Calculate new position as percentage
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    // Update position visually
    draggedAnnotation.element.style.left = x + '%';
    draggedAnnotation.element.style.top = y + '%';
});

// Global mouse up handler for dragging
document.addEventListener('mouseup', function(e) {
    if (!draggedAnnotation) return;

    const img = document.getElementById('retroImage');
    const rect = img.getBoundingClientRect();

    // Calculate final position
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    // Send update to server if it was actually dragged
    if (isDragging) {
        updateAnnotationPosition(draggedAnnotation.id, x, y);
    }

    // Reset cursor
    draggedAnnotation.element.style.cursor = 'grab';
    draggedAnnotation = null;
});

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
    // Check for Ctrl+Z (Windows/Linux) or Cmd+Z (Mac)
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault(); // Prevent default browser undo
        undoLastAnnotation();
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (eventSource) {
        eventSource.close();
    }
});
