const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const selectionInfo = document.getElementById('selectionInfo');
const popupOverlay = document.getElementById('popupOverlay');
const nodePopup = document.getElementById('nodePopup');
const popupTitle = document.getElementById('popupTitle');
const testField = document.getElementById('testField');
const dataField = document.getElementById('dataField');
const cancelBtn = document.getElementById('cancelBtn');
const submitBtn = document.getElementById('submitBtn');

let nodes = [];
let connections = [];
let draggingNode = null;
let isDraggingFromSidebar = false;
let isDraggingConnection = false;
let startPort = null;
let currentLine = null;
let selectedNodes = new Set();
let selectedConnections = new Set();
let selectedConnection = null; // Keep for backward compatibility

// Selection box variables
let isSelecting = false;
let selectionStart = { x: 0, y: 0 };
let selectionEnd = { x: 0, y: 0 };
let selectionBox = null;

// Popup variables
let currentEditingNode = null;
let nodeData = {}; // Store node data for session

// Only the specified node types
const nodeTypes = ['DataSet', 'DataLoader', 'Linear', 'Conv2d', 'Dropout', 'ReLU', 'Sigmoid'];


// Add event listeners for popup buttons
cancelBtn.addEventListener('click', hideNodePopup);
submitBtn.addEventListener('click', saveNodeData);

// Also close popup when clicking on overlay
popupOverlay.addEventListener('click', hideNodePopup);

// Close popup with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nodePopup.style.display === 'block') {
        hideNodePopup();
    }
});

// Show node configuration popup
function showNodePopup(node) {
    currentEditingNode = node;
    popupTitle.textContent = `${node.type} Configuration`;
    testField.value = nodeData[node.id]?.test || '';
    dataField.value = nodeData[node.id]?.data || '';
    
    // Center the popup
    nodePopup.style.left = '50%';
    nodePopup.style.top = '50%';
    nodePopup.style.transform = 'translate(-50%, -50%)';
    
    popupOverlay.style.display = 'block';
    nodePopup.style.display = 'block';
    testField.focus();
}

// Hide node configuration popup
function hideNodePopup() {
    popupOverlay.style.display = 'none';
    nodePopup.style.display = 'none';
    currentEditingNode = null;
}

// Save node data
function saveNodeData() {
    if (currentEditingNode) {
        if (!nodeData[currentEditingNode.id]) {
            nodeData[currentEditingNode.id] = {};
        }
        nodeData[currentEditingNode.id].test = testField.value;
        nodeData[currentEditingNode.id].data = dataField.value;
    }
    hideNodePopup();
}

// Set canvas size
function resizeCanvas() {
    canvas.width = window.innerWidth - 200;
    canvas.height = window.innerHeight;
    drawGrid();
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Update selection info display
function updateSelectionInfo() {
    const nodeCount = selectedNodes.size;
    const connectionCount = selectedConnections.size;
    const total = nodeCount + connectionCount;
    
    if (total > 0) {
        let text = '';
        if (nodeCount > 0 && connectionCount > 0) {
            text = `${nodeCount} node${nodeCount > 1 ? 's' : ''}, ${connectionCount} connection${connectionCount > 1 ? 's' : ''} selected`;
        } else if (nodeCount > 0) {
            text = `${nodeCount} node${nodeCount > 1 ? 's' : ''} selected`;
        } else if (connectionCount > 0) {
            text = `${connectionCount} connection${connectionCount > 1 ? 's' : ''} selected`;
        }
        selectionInfo.textContent = text;
        selectionInfo.style.display = 'block';
    } else {
        selectionInfo.style.display = 'none';
    }
}

// Calculate distance from point to bezier curve (approximation)
function distanceToConnection(px, py, conn) {
    const startNode = nodes.find(n => n.id === conn.fromNode);
    const endNode = nodes.find(n => n.id === conn.toNode);
    if (!startNode || !endNode) return Infinity;

    const canvasRect = canvas.getBoundingClientRect();
    const startPort = startNode.element.querySelector('.port-output');
    const endPort = endNode.element.querySelector('.port-input');
    const startRect = startPort.getBoundingClientRect();
    const endRect = endPort.getBoundingClientRect();
    
    const startX = startRect.left + startRect.width / 2 - canvasRect.left;
    const startY = startRect.top + startRect.height / 2 - canvasRect.top;
    const endX = endRect.left + endRect.width / 2 - canvasRect.left;
    const endY = endRect.top + endRect.height / 2 - canvasRect.top;
    
    const cp1x = startX + (endX - startX) / 2;
    const cp1y = startY;
    const cp2x = endX - (endX - startX) / 2;
    const cp2y = endY;
    
    // Sample points along the bezier curve and find minimum distance
    let minDistance = Infinity;
    const samples = 50;
    
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const t2 = t * t;
        const t3 = t2 * t;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const mt3 = mt2 * mt;
        
        // Bezier curve formula
        const x = mt3 * startX + 3 * mt2 * t * cp1x + 3 * mt * t2 * cp2x + t3 * endX;
        const y = mt3 * startY + 3 * mt2 * t * cp1y + 3 * mt * t2 * cp2y + t3 * endY;
        
        const dx = px - x;
        const dy = py - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < minDistance) {
            minDistance = distance;
        }
    }
    
    return minDistance;
}

// Find connection at given point
function getConnectionAtPoint(x, y) {
    const threshold = 12; // Increased threshold for easier clicking
    let closestConnection = null;
    let closestDistance = threshold;
    
    connections.forEach((conn, index) => {
        const distance = distanceToConnection(x, y, conn);
        if (distance < closestDistance) {
            closestConnection = index;
            closestDistance = distance;
        }
    });
    
    return closestConnection;
}

// Draw grid and connections
function drawGrid() {
    const gridSize = 20;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;

    // Draw grid
    for (let x = 0; x <= canvas.width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
    }
    for (let y = 0; y <= canvas.height; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    // Draw connections
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    const canvasRect = canvas.getBoundingClientRect();
    connections.forEach((conn, index) => {
        const startNode = nodes.find(n => n.id === conn.fromNode);
        const endNode = nodes.find(n => n.id === conn.toNode);
        if (startNode && endNode) {
            const startPort = startNode.element.querySelector('.port-output');
            const endPort = endNode.element.querySelector('.port-input');
            const startRect = startPort.getBoundingClientRect();
            const endRect = endPort.getBoundingClientRect();
            const startX = startRect.left + startRect.width / 2 - canvasRect.left;
            const startY = startRect.top + startRect.height / 2 - canvasRect.top;
            const endX = endRect.left + endRect.width / 2 - canvasRect.left;
            const endY = endRect.top + endRect.height / 2 - canvasRect.top;
            ctx.beginPath();
            ctx.strokeStyle = selectedConnections.has(index) ? '#007bff' : '#333';
            ctx.lineWidth = selectedConnections.has(index) ? 4 : 2;
            ctx.moveTo(startX, startY);
            const cp1x = startX + (endX - startX) / 2;
            const cp1y = startY;
            const cp2x = endX - (endX - startX) / 2;
            const cp2y = endY;
            ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
            ctx.stroke();
            
            // Store connection path for later reference
            conn._path = { startX, startY, endX, endY, cp1x, cp1y, cp2x, cp2y };
        }
    });

    // Draw temporary connection line during drag
    if (isDraggingConnection && currentLine) {
        ctx.beginPath();
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.moveTo(currentLine.startX, currentLine.startY);
        ctx.bezierCurveTo(
            currentLine.startX + (currentLine.endX - currentLine.startX) / 2, currentLine.startY,
            currentLine.endX - (currentLine.endX - currentLine.startX) / 2, currentLine.endY,
            currentLine.endX, currentLine.endY
        );
        ctx.stroke();
    }

    // Draw selection box
    if (isSelecting && selectionBox) {
        ctx.beginPath();
        ctx.strokeStyle = '#007bff';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.fillStyle = 'rgba(0, 123, 255, 0.1)';
        
        const width = selectionBox.width;
        const height = selectionBox.height;
        
        ctx.fillRect(selectionBox.x, selectionBox.y, width, height);
        ctx.strokeRect(selectionBox.x, selectionBox.y, width, height);
        ctx.setLineDash([]);
    }

    // Update node positions and selection state
    nodes.forEach(node => {
        const div = node.element;
        div.style.left = (node.x + 200) + 'px';
        div.style.top = node.y + 'px';
        div.classList.toggle('selected', selectedNodes.has(node));
    });
}

// Check if a point is inside a rectangle
function isPointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.width && 
            y >= rect.y && y <= rect.y + rect.height;
}

// Check if two rectangles intersect
function rectsIntersect(rect1, rect2) {
    return !(rect1.x + rect1.width < rect2.x || 
            rect2.x + rect2.width < rect1.x || 
            rect1.y + rect1.height < rect2.y || 
            rect2.y + rect2.height < rect1.y);
}

// Get nodes within selection box
function getNodesInSelection() {
    if (!selectionBox) return [];
    
    return nodes.filter(node => {
        const nodeRect = {
            x: node.x,
            y: node.y,
            width: 120,
            height: 30
        };
        return rectsIntersect(selectionBox, nodeRect);
    });
}

// Check if a bezier curve intersects with a rectangle
function bezierIntersectsRect(startX, startY, cp1x, cp1y, cp2x, cp2y, endX, endY, rect) {
    // Sample points along the bezier curve and check if any are inside the rectangle
    const samples = 100;
    
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const t2 = t * t;
        const t3 = t2 * t;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const mt3 = mt2 * mt;
        
        // Bezier curve formula
        const x = mt3 * startX + 3 * mt2 * t * cp1x + 3 * mt * t2 * cp2x + t3 * endX;
        const y = mt3 * startY + 3 * mt2 * t * cp1y + 3 * mt * t2 * cp2y + t3 * endY;
        
        // Check if point is inside rectangle
        if (x >= rect.x && x <= rect.x + rect.width && 
            y >= rect.y && y <= rect.y + rect.height) {
            return true;
        }
    }
    
    return false;
}

// Get connections within selection box
function getConnectionsInSelection() {
    if (!selectionBox) return [];
    
    const connectionsInSelection = [];
    const canvasRect = canvas.getBoundingClientRect();
    
    connections.forEach((conn, index) => {
        const startNode = nodes.find(n => n.id === conn.fromNode);
        const endNode = nodes.find(n => n.id === conn.toNode);
        
        if (startNode && endNode) {
            const startPort = startNode.element.querySelector('.port-output');
            const endPort = endNode.element.querySelector('.port-input');
            const startRect = startPort.getBoundingClientRect();
            const endRect = endPort.getBoundingClientRect();
            
            const startX = startRect.left + startRect.width / 2 - canvasRect.left;
            const startY = startRect.top + startRect.height / 2 - canvasRect.top;
            const endX = endRect.left + endRect.width / 2 - canvasRect.left;
            const endY = endRect.top + endRect.height / 2 - canvasRect.top;
            
            const cp1x = startX + (endX - startX) / 2;
            const cp1y = startY;
            const cp2x = endX - (endX - startX) / 2;
            const cp2y = endY;
            
            if (bezierIntersectsRect(startX, startY, cp1x, cp1y, cp2x, cp2y, endX, endY, selectionBox)) {
                connectionsInSelection.push(index);
            }
        }
    });
    
    return connectionsInSelection;
}

// Update sidebar to show only the five node types
function updateSidebar() {
    const nodeList = document.getElementById('nodeList');
    nodeList.innerHTML = '';

    // Show only the specified node types
    nodeTypes.forEach(type => {
        const div = document.createElement('div');
        div.className = 'sidebar-node';
        div.draggable = true;
        div.dataset.type = type;
        div.innerText = type;
        nodeList.appendChild(div);
        div.addEventListener('dragstart', (e) => handleDragStart(e, type));
        div.addEventListener('dragend', (e) => handleDragEnd(e, type));
    });
}

// Handle drag start from sidebar
function handleDragStart(e, type) {
    isDraggingFromSidebar = true;
    e.dataTransfer.setData('text/plain', type);
    const sidebarNode = document.querySelector(`.sidebar-node[data-type="${type}"]`);
    sidebarNode.classList.add('dragging');
}

// Handle drag end from sidebar
function handleDragEnd(e, type) {
    const sidebarNode = document.querySelector(`.sidebar-node[data-type="${type}"]`);
    sidebarNode.classList.remove('dragging');
}

// Handle drop on canvas
canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
});

canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    if (isDraggingFromSidebar) {
        const type = e.dataTransfer.getData('text/plain');
        const x = e.clientX - 200;
        const y = e.clientY;
        if (x >= 0) {
            addNode(type, x, y);
        }
        isDraggingFromSidebar = false;
    }
});

// Canvas mouse events for selection box and connection selection
canvas.addEventListener('mousedown', (e) => {
    const canvasRect = canvas.getBoundingClientRect();
    const x = e.clientX - canvasRect.left;
    const y = e.clientY - canvasRect.top;
    
    // Check if clicking on a connection line first
    const clickedConnection = getConnectionAtPoint(x, y);
    
    if (clickedConnection !== null) {
        e.preventDefault();
        e.stopPropagation();
        // Clicked on a connection line
        if (!e.ctrlKey && !e.metaKey) {
            selectedNodes.clear();
            selectedConnections.clear();
            selectedConnection = clickedConnection;
            selectedConnections.add(clickedConnection);
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
        } else {
            selectedConnection = clickedConnection;
            if (selectedConnections.has(clickedConnection)) {
                selectedConnections.delete(clickedConnection);
            } else {
                selectedConnections.add(clickedConnection);
            }
        }
        drawGrid();
        updateSelectionInfo();
        return;
    }
    
    // Check if clicking on empty space (not on a node or port)
    const clickedElement = document.elementFromPoint(e.clientX, e.clientY);
    if (clickedElement === canvas) {
        isSelecting = true;
        selectionStart = { x, y };
        selectionEnd = { x, y };
        
        // Clear selection if not holding Ctrl/Cmd
        if (!e.ctrlKey && !e.metaKey) {
            selectedNodes.clear();
            selectedConnections.clear();
            selectedConnection = null;
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
        }
        
        drawGrid();
        updateSelectionInfo();
    }
});

// Add click event for connection selection (separate from mousedown for drag operations)
canvas.addEventListener('click', (e) => {
    const canvasRect = canvas.getBoundingClientRect();
    const x = e.clientX - canvasRect.left;
    const y = e.clientY - canvasRect.top;
    
    // Check if clicking on a connection line
    const clickedConnection = getConnectionAtPoint(x, y);
    
    if (clickedConnection !== null) {
        e.preventDefault();
        e.stopPropagation();
        
        if (!e.ctrlKey && !e.metaKey) {
            selectedNodes.clear();
            selectedConnection = clickedConnection;
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
        }
        
        drawGrid();
        updateSelectionInfo();
    }
});

canvas.addEventListener('mousemove', (e) => {
    if (isSelecting) {
        const canvasRect = canvas.getBoundingClientRect();
        selectionEnd = {
            x: e.clientX - canvasRect.left,
            y: e.clientY - canvasRect.top
        };
        
        // Calculate selection box
        selectionBox = {
            x: Math.min(selectionStart.x, selectionEnd.x),
            y: Math.min(selectionStart.y, selectionEnd.y),
            width: Math.abs(selectionEnd.x - selectionStart.x),
            height: Math.abs(selectionEnd.y - selectionStart.y)
        };
        
        drawGrid();
    }
});

canvas.addEventListener('mouseup', (e) => {
    if (isSelecting) {
        const nodesInSelection = getNodesInSelection();
        const connectionsInSelection = getConnectionsInSelection();
        
        // Add nodes to selection
        if (e.ctrlKey || e.metaKey) {
            // Toggle selection for Ctrl+click
            nodesInSelection.forEach(node => {
                if (selectedNodes.has(node)) {
                    selectedNodes.delete(node);
                } else {
                    selectedNodes.add(node);
                }
            });
            
            // Toggle connections
            connectionsInSelection.forEach(connIndex => {
                if (selectedConnections.has(connIndex)) {
                    selectedConnections.delete(connIndex);
                } else {
                    selectedConnections.add(connIndex);
                }
            });
        } else {
            // Replace selection
            selectedNodes.clear();
            selectedConnections.clear();
            nodesInSelection.forEach(node => selectedNodes.add(node));
            connectionsInSelection.forEach(connIndex => selectedConnections.add(connIndex));
        }
        
        // Update backward compatibility
        selectedConnection = selectedConnections.size === 1 ? Array.from(selectedConnections)[0] : null;
        
        isSelecting = false;
        selectionBox = null;
        drawGrid();
        updateSelectionInfo();
    }
});

// Add a new node
function addNode(type, x, y) {
    const node = {
        id: Date.now(),
        type: type,
        x: Math.round((x - 10) / 50) * 50,
        y: Math.round((y - 10) / 50) * 50,
        element: null
    };

    const div = document.createElement('div');
    div.className = 'node';
    div.innerText = type;

    // Add input and output ports
    const inputPort = document.createElement('div');
    inputPort.className = 'port port-input';
    inputPort.dataset.nodeId = node.id;
    inputPort.dataset.portType = 'input';
    div.appendChild(inputPort);

    const outputPort = document.createElement('div');
    outputPort.className = 'port port-output';
    outputPort.dataset.nodeId = node.id;
    outputPort.dataset.portType = 'output';
    div.appendChild(outputPort);

    div.style.left = (node.x + 200) + 'px';
    div.style.top = node.y + 'px';
    document.body.appendChild(div);
    node.element = div;

    // Node selection
    div.addEventListener('click', (e) => {
        if (!e.target.classList.contains('port')) {
            e.stopPropagation();
            
            if (e.ctrlKey || e.metaKey) {
                // Toggle selection with Ctrl/Cmd
                if (selectedNodes.has(node)) {
                    selectedNodes.delete(node);
                } else {
                    selectedNodes.add(node);
                }
            } else {
                // Single selection
                selectedNodes.clear();
                selectedConnections.clear();
                selectedNodes.add(node);
            }
            
            selectedConnection = null;
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
            drawGrid();
            updateSelectionInfo();
        }
    });

    // Double-click to open configuration popup
    div.addEventListener('dblclick', (e) => {
        if (!e.target.classList.contains('port')) {
            e.stopPropagation();
            showNodePopup(node);
        }
    });

    // Drag functionality for nodes
    let isDragging = false;
    let offsetX, offsetY;

    div.addEventListener('mousedown', (e) => {
        if (!e.target.classList.contains('port')) {
            isDragging = true;
            draggingNode = node;
            offsetX = e.clientX - node.x - 200;
            offsetY = e.clientY - node.y;
            
            // If this node isn't selected, make it the only selection
            if (!selectedNodes.has(node) && !e.ctrlKey && !e.metaKey) {
                selectedNodes.clear();
                selectedNodes.add(node);
                updateSelectionInfo();
            }
        }
    });

    document.addEventListener('mousemove', (e) => {
        if (isDragging && draggingNode === node) {
            const deltaX = (e.clientX - offsetX - 200) - node.x;
            const deltaY = (e.clientY - offsetY) - node.y;
            
            // Move all selected nodes
            selectedNodes.forEach(selectedNode => {
                let newX = selectedNode.x + deltaX;
                selectedNode.x = Math.max(0, newX);
                selectedNode.y = selectedNode.y + deltaY;
            });
            
            drawGrid();
        }
    });

    document.addEventListener('mouseup', (e) => {
        if (isDragging && draggingNode === node) {
            // Snap all selected nodes to grid
            selectedNodes.forEach(selectedNode => {
                selectedNode.x = Math.max(0, Math.round(selectedNode.x / 50) * 50);
                selectedNode.y = Math.round(selectedNode.y / 50) * 50;
            });
            drawGrid();
        }
        isDragging = false;
        draggingNode = null;
    });

    // Handle connection dragging from ports
    [inputPort, outputPort].forEach(port => {
        port.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            isDraggingConnection = true;
            startPort = port;
            const rect = port.getBoundingClientRect();
            const canvasRect = canvas.getBoundingClientRect();
            currentLine = {
                startX: rect.left + rect.width / 2 - canvasRect.left,
                startY: rect.top + rect.height / 2 - canvasRect.top,
                endX: rect.left + rect.width / 2 - canvasRect.left,
                endY: rect.top + rect.height / 2 - canvasRect.top
            };
        });

        port.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedNodes.clear();
            selectedConnections.clear();
            selectedConnection = null;
            nodes.forEach(n => n.element.classList.remove('selected'));
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
            port.classList.add('selected');
            connections.forEach((c, index) => {
                if (
                    (c.fromNode === parseInt(port.dataset.nodeId) && port.dataset.portType === 'output') ||
                    (c.toNode === parseInt(port.dataset.nodeId) && port.dataset.portType === 'input')
                ) {
                    selectedConnection = index;
                    selectedConnections.clear();
                    selectedConnections.add(index);
                }
            });
            drawGrid();
            updateSelectionInfo();
        });
    });

    document.addEventListener('mousemove', (e) => {
        if (isDraggingConnection && startPort) {
            const canvasRect = canvas.getBoundingClientRect();
            currentLine.endX = e.clientX - canvasRect.left;
            currentLine.endY = e.clientY - canvasRect.top;
            drawGrid();
        }
    });

    document.addEventListener('mouseup', (e) => {
        if (isDraggingConnection && startPort && e.target.classList.contains('port')) {
            const endPort = e.target;
            if (startPort !== endPort && startPort.dataset.portType !== endPort.dataset.portType) {
                const fromNode = parseInt(startPort.dataset.nodeId);
                const toNode = parseInt(endPort.dataset.nodeId);
                if (startPort.dataset.portType === 'output') {
                    connections.push({ fromNode, toNode });
                } else {
                    connections.push({ fromNode: toNode, toNode: fromNode });
                }
            }
        }
        isDraggingConnection = false;
        startPort = null;
        currentLine = null;
        drawGrid();
    });

    nodes.push(node);
    drawGrid();
}

// Handle deletion with Delete or Backspace key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodes.size > 0) {
            // Delete selected nodes and their stored data
            const nodesToDelete = Array.from(selectedNodes);
            nodesToDelete.forEach(node => {
                nodes = nodes.filter(n => n !== node);
                connections = connections.filter(c => c.fromNode !== node.id && c.toNode !== node.id);
                node.element.remove();
                // Clean up stored node data
                delete nodeData[node.id];
            });
            selectedNodes.clear();
        }
        
        if (selectedConnections.size > 0) {
            // Delete selected connections (sort indices in descending order to avoid index shifting)
            const connectionsToDelete = Array.from(selectedConnections).sort((a, b) => b - a);
            connectionsToDelete.forEach(index => {
                connections.splice(index, 1);
            });
            selectedConnections.clear();
            selectedConnection = null;
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
        } else if (selectedConnection !== null && selectedConnections.size === 0) {
            // Handle backward compatibility - single connection deletion
            connections.splice(selectedConnection, 1);
            selectedConnection = null;
            nodes.forEach(n => n.element.querySelectorAll('.port').forEach(p => p.classList.remove('selected')));
        }
        
        drawGrid();
        updateSelectionInfo();
    }
});

// Select all with Ctrl+A
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        selectedNodes.clear();
        selectedConnections.clear();
        nodes.forEach(node => selectedNodes.add(node));
        connections.forEach((conn, index) => selectedConnections.add(index));
        selectedConnection = null;
        drawGrid();
        updateSelectionInfo();
    }
});

// Initial grid draw and sidebar update
drawGrid();
updateSidebar();
updateSelectionInfo();

let tabs = [];
let currentTabIndex = -1;

function createTab(name) {
  const newTab = {
    name: name || `Flow ${tabs.length + 1}`,
    nodes: [],
    connections: [],
    nodeData: {}
  };
  tabs.push(newTab);
  switchTab(tabs.length - 1);
}


function updateTabBar() {
  const tabsDiv = document.getElementById('tabs');
  tabsDiv.innerHTML = '';

  tabs.forEach((tab, i) => {
    const btn = document.createElement('div');
    btn.className = 'tab' + (i === currentTabIndex ? ' active' : '');
    btn.innerText = tab.name;
    btn.onclick = () => switchTab(i);
    tabsDiv.appendChild(btn);
  });

  // Add the "+" tab
  const addBtn = document.createElement('button');
  addBtn.className = 'tab add-tab';
  addBtn.innerText = '+';
  addBtn.onclick = () => createTab();
  tabsDiv.appendChild(addBtn);
}


function switchTab(index) {
  if (currentTabIndex !== -1) {
    // Save current workspace
    tabs[currentTabIndex].nodes = nodes;
    tabs[currentTabIndex].connections = connections;
    tabs[currentTabIndex].nodeData = nodeData;
  }

  // Load new workspace
  currentTabIndex = index;
  const tab = tabs[currentTabIndex];

  nodes = tab.nodes || [];
  connections = tab.connections || [];
  nodeData = tab.nodeData || {};

  // Clear old DOM nodes
  document.querySelectorAll('.node').forEach(el => el.remove());

  // Reattach each node’s DOM element
  nodes.forEach(n => document.body.appendChild(n.element));

  drawGrid();
  updateSelectionInfo();
  updateTabBar();
}


document.getElementById('addTabBtn').addEventListener('click', () => {
  createTab();
});

createTab("Flow 1");

