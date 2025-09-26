// Enhanced Node class with ports and interaction
class Node {
  constructor(id, type, x, y, data = {}) {
    this.id = id;
    this.type = type;
    this.x = x;
    this.y = y;
    this.data = data;
    this.selected = false;
    this.element = this.createElement();
    this.setupEvents();
  }

  createElement() {
    const div = document.createElement("div");
    div.classList.add("node");
    div.setAttribute("data-id", this.id);
    div.innerText = this.type;
    div.style.left = `${this.x + 200}px`;
    div.style.top = `${this.y}px`;

    // Add ports
    const inputPort = document.createElement("div");
    inputPort.className = "port port-input";
    inputPort.dataset.nodeId = this.id;
    inputPort.dataset.portType = "input";
    div.appendChild(inputPort);

    const outputPort = document.createElement("div");
    outputPort.className = "port port-output";
    outputPort.dataset.nodeId = this.id;
    outputPort.dataset.portType = "output";
    div.appendChild(outputPort);

    return div;
  }

  updatePosition(x, y) {
    this.x = x;
    this.y = y;
    this.element.style.left = `${x + 200}px`;
    this.element.style.top = `${y}px`;
  }

  setSelected(selected) {
    this.selected = selected;
    this.element.classList.toggle("selected", selected);
  }

  setupEvents() {
    // Click selection
    this.element.addEventListener("click", (e) => {
      if (!e.target.classList.contains("port")) {
        e.stopPropagation();
        editor.handleNodeClick(this, e);
      }
    });

    // Double-click configuration
    this.element.addEventListener("dblclick", (e) => {
      if (!e.target.classList.contains("port")) {
        e.stopPropagation();
        editor.showNodeConfig(this);
      }
    });

    // Drag handling
    this.element.addEventListener("mousedown", (e) => {
      if (!e.target.classList.contains("port")) {
        editor.startNodeDrag(this, e);
      }
    });

    // Port events
    const ports = this.element.querySelectorAll(".port");
    ports.forEach(port => {
      port.addEventListener("mousedown", (e) => {
        e.stopPropagation();
        editor.startConnection(port);
      });
      
      port.addEventListener("click", (e) => {
        e.stopPropagation();
        editor.handlePortClick(port, this);
      });
    });
  }

  destroy() {
    this.element.remove();
  }
}

// Enhanced Connection class with selection
class Connection {
  constructor(sourceNode, targetNode, canvas) {
    this.sourceNode = sourceNode;
    this.targetNode = targetNode;
    this.canvas = canvas;
    this.selected = false;
    this.path = null;
  }

  update() {
    const canvasRect = this.canvas.getBoundingClientRect();
    const sourcePort = this.sourceNode.element.querySelector(".port-output");
    const targetPort = this.targetNode.element.querySelector(".port-input");
    
    const sourceRect = sourcePort.getBoundingClientRect();
    const targetRect = targetPort.getBoundingClientRect();
    
    const sx = sourceRect.left + sourceRect.width / 2 - canvasRect.left;
    const sy = sourceRect.top + sourceRect.height / 2 - canvasRect.top;
    const tx = targetRect.left + targetRect.width / 2 - canvasRect.left;
    const ty = targetRect.top + targetRect.height / 2 - canvasRect.top;
    
    this.path = { sx, sy, tx, ty };
  }

  distanceToPoint(px, py) {
    if (!this.path) return Infinity;
    
    const { sx, sy, tx, ty } = this.path;
    const cp1x = sx + (tx - sx) / 2;
    const cp1y = sy;
    const cp2x = tx - (tx - sx) / 2;
    const cp2y = ty;
    
    let minDistance = Infinity;
    for (let i = 0; i <= 50; i++) {
      const t = i / 50;
      const t2 = t * t;
      const t3 = t2 * t;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const mt3 = mt2 * mt;
      
      const x = mt3 * sx + 3 * mt2 * t * cp1x + 3 * mt * t2 * cp2x + t3 * tx;
      const y = mt3 * sy + 3 * mt2 * t * cp1y + 3 * mt * t2 * cp2y + t3 * ty;
      
      const distance = Math.sqrt((px - x) ** 2 + (py - y) ** 2);
      minDistance = Math.min(minDistance, distance);
    }
    
    return minDistance;
  }

  setSelected(selected) {
    this.selected = selected;
  }
}

// Enhanced Graph class with selection and interaction
class Graph {
  constructor(container, canvas) {
    this.container = container;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.nodes = new Map();
    this.connections = [];
    this.selectedNodes = new Set();
    this.selectedConnections = new Set();
  }

  addNode(node) {
    this.nodes.set(node.id, node);
    this.container.appendChild(node.element);
  }

  removeNode(nodeId) {
    const node = this.nodes.get(nodeId);
    if (node) {
      // Remove connections
      this.connections = this.connections.filter(conn => 
        conn.sourceNode.id !== nodeId && conn.targetNode.id !== nodeId
      );
      node.destroy();
      this.nodes.delete(nodeId);
    }
  }

  connect(sourceId, targetId) {
    const source = this.nodes.get(sourceId);
    const target = this.nodes.get(targetId);
    if (source && target) {
      // Check if connection already exists
      const exists = this.connections.some(conn => 
        conn.sourceNode.id === sourceId && conn.targetNode.id === targetId
      );
      if (!exists) {
        const connection = new Connection(source, target, this.canvas);
        this.connections.push(connection);
      }
    }
  }

  updateConnections() {
    this.connections.forEach(c => c.update());
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Draw grid
    this.drawGrid();
    
    // Update and draw connections
    this.updateConnections();
    this.connections.forEach(conn => this.drawConnection(conn));
  }

  drawGrid() {
    const gridSize = 20;
    this.ctx.strokeStyle = "#ddd";
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    
    for (let x = 0; x <= this.canvas.width; x += gridSize) {
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.canvas.height);
    }
    for (let y = 0; y <= this.canvas.height; y += gridSize) {
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.canvas.width, y);
    }
    this.ctx.stroke();
  }

  drawConnection(conn) {
    if (!conn.path) return;
    
    const { sx, sy, tx, ty } = conn.path;
    const cp1x = sx + (tx - sx) / 2;
    const cp1y = sy;
    const cp2x = tx - (tx - sx) / 2;
    const cp2y = ty;
    
    this.ctx.beginPath();
    this.ctx.strokeStyle = conn.selected ? "#007bff" : "#333";
    this.ctx.lineWidth = conn.selected ? 4 : 2;
    this.ctx.moveTo(sx, sy);
    this.ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, tx, ty);
    this.ctx.stroke();
  }

  getConnectionAt(x, y) {
    const threshold = 12;
    return this.connections.find(conn => conn.distanceToPoint(x, y) < threshold);
  }

  selectNode(node, multi = false) {
    if (!multi) {
      this.selectedNodes.clear();
      this.selectedConnections.clear();
    }
    
    if (this.selectedNodes.has(node)) {
      this.selectedNodes.delete(node);
    } else {
      this.selectedNodes.add(node);
    }
    
    this.updateSelection();
  }

  selectConnection(conn, multi = false) {
    if (!multi) {
      this.selectedNodes.clear();
      this.selectedConnections.clear();
    }
    
    if (this.selectedConnections.has(conn)) {
      this.selectedConnections.delete(conn);
    } else {
      this.selectedConnections.add(conn);
    }
    
    this.updateSelection();
  }

  updateSelection() {
    // Update node selection state
    this.nodes.forEach(node => {
      node.setSelected(this.selectedNodes.has(node));
    });
    
    // Update connection selection state
    this.connections.forEach(conn => {
      conn.setSelected(this.selectedConnections.has(conn));
    });
    
    // Update selection info
    this.updateSelectionInfo();
  }

  updateSelectionInfo() {
    const nodeCount = this.selectedNodes.size;
    const connCount = this.selectedConnections.size;
    const total = nodeCount + connCount;
    
    const info = document.getElementById("selectionInfo");
    if (total > 0) {
      let text = "";
      if (nodeCount > 0 && connCount > 0) {
        text = `${nodeCount} node${nodeCount > 1 ? 's' : ''}, ${connCount} connection${connCount > 1 ? 's' : ''} selected`;
      } else if (nodeCount > 0) {
        text = `${nodeCount} node${nodeCount > 1 ? 's' : ''} selected`;
      } else {
        text = `${connCount} connection${connCount > 1 ? 's' : ''} selected`;
      }
      info.textContent = text;
      info.style.display = "block";
    } else {
      info.style.display = "none";
    }
  }

  deleteSelected() {
    // Delete selected nodes
    this.selectedNodes.forEach(node => {
      this.removeNode(node.id);
    });
    
    // Delete selected connections
    this.selectedConnections.forEach(conn => {
      const index = this.connections.indexOf(conn);
      if (index > -1) this.connections.splice(index, 1);
    });
    
    this.selectedNodes.clear();
    this.selectedConnections.clear();
    this.updateSelection();
  }

  toJSON() {
    const nodes = Array.from(this.nodes.values()).map(node => ({
      id: node.id,
      type: node.type,
      x: node.x,
      y: node.y,
      data: node.data
    }));

    const connections = this.connections.map(conn => ({
      source: conn.sourceNode.id,
      target: conn.targetNode.id
    }));

    return {
      nodes,
      connections
    };
  }
}

// Main Editor class
class NodeEditor {
  constructor() {
    this.canvas = document.getElementById("canvas");
    this.container = document.body;
    this.graph = new Graph(this.container, this.canvas);
    this.nodeTypes = ["DataSet", "DataLoader", "Linear", "Conv2d", "Dropout", "ReLU", "Sigmoid"];
    this.nextNodeId = 1;
    
    // Interaction state
    this.dragging = null;
    this.dragOffset = { x: 0, y: 0 };
    this.connecting = false;
    this.connectionStart = null;
    this.tempLine = null;
    
    this.setupCanvas();
    this.setupSidebar();
    this.setupEvents();
    this.setupGenerateButton();
  }

  setupGenerateButton() {
    // Find or create generate button
    let generateBtn = document.getElementById("generateBtn");
    if (!generateBtn) {
      generateBtn = document.createElement("button");
      generateBtn.id = "generateBtn";
      generateBtn.textContent = "Generate JSON";
      generateBtn.style.cssText = `
        position: fixed;
        top: 10px;
        right: 10px;
        padding: 10px 20px;
        background: #28a745;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        z-index: 100;
      `;
      document.body.appendChild(generateBtn);
    }
    
    generateBtn.onclick = () => this.showJSONPopup();
  }

  setupCanvas() {
    this.canvas.width = window.innerWidth - 200;
    this.canvas.height = window.innerHeight;
    window.addEventListener("resize", () => {
      this.canvas.width = window.innerWidth - 200;
      this.canvas.height = window.innerHeight;
      this.graph.render();
    });
  }

  setupSidebar() {
    const nodeList = document.getElementById("nodeList");
    nodeList.innerHTML = "";
    
    this.nodeTypes.forEach(type => {
      const div = document.createElement("div");
      div.className = "sidebar-node";
      div.draggable = true;
      div.textContent = type;
      div.addEventListener("dragstart", e => e.dataTransfer.setData("text/plain", type));
      nodeList.appendChild(div);
    });
  }

  setupEvents() {
    // Canvas drop
    this.canvas.addEventListener("dragover", e => e.preventDefault());
    this.canvas.addEventListener("drop", e => {
      e.preventDefault();
      const type = e.dataTransfer.getData("text/plain");
      if (type && this.nodeTypes.includes(type)) {
        this.addNode(type, e.clientX - 200, e.clientY);
      }
    });

    // Canvas click for connection selection
    this.canvas.addEventListener("click", e => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const conn = this.graph.getConnectionAt(x, y);
      
      if (conn) {
        e.stopPropagation();
        this.graph.selectConnection(conn, e.ctrlKey || e.metaKey);
      } else {
        if (!e.ctrlKey && !e.metaKey) {
          this.graph.selectedNodes.clear();
          this.graph.selectedConnections.clear();
          this.graph.updateSelection();
        }
      }
      this.graph.render();
    });

    // Global mouse events
    document.addEventListener("mousemove", e => {
      if (this.dragging) {
        const newX = Math.max(0, e.clientX - this.dragOffset.x - 200);
        const newY = e.clientY - this.dragOffset.y;
        
        // Move all selected nodes
        const deltaX = newX - this.dragging.x;
        const deltaY = newY - this.dragging.y;
        
        this.graph.selectedNodes.forEach(node => {
          node.updatePosition(node.x + deltaX, node.y + deltaY);
        });
        
        this.graph.render();
      }
      
      if (this.connecting && this.tempLine) {
        const rect = this.canvas.getBoundingClientRect();
        this.tempLine.endX = e.clientX - rect.left;
        this.tempLine.endY = e.clientY - rect.top;
        this.drawTempConnection();
      }
    });

    document.addEventListener("mouseup", e => {
      if (this.dragging) {
        // Snap to grid
        this.graph.selectedNodes.forEach(node => {
          const snappedX = Math.max(0, Math.round(node.x / 50) * 50);
          const snappedY = Math.round(node.y / 50) * 50;
          node.updatePosition(snappedX, snappedY);
        });
        this.dragging = null;
        this.graph.render();
      }
      
      if (this.connecting) {
        const target = e.target;
        if (target.classList.contains("port") && target !== this.connectionStart) {
          const sourceNodeId = parseInt(this.connectionStart.dataset.nodeId);
          const targetNodeId = parseInt(target.dataset.nodeId);
          const sourceType = this.connectionStart.dataset.portType;
          const targetType = target.dataset.portType;
          
          if (sourceType !== targetType) {
            if (sourceType === "output") {
              this.graph.connect(sourceNodeId, targetNodeId);
            } else {
              this.graph.connect(targetNodeId, sourceNodeId);
            }
          }
        }
        
        this.connecting = false;
        this.connectionStart = null;
        this.tempLine = null;
        this.graph.render();
      }
    });

    // Keyboard events
    document.addEventListener("keydown", e => {
      if (e.key === "Delete" || e.key === "Backspace") {
        this.graph.deleteSelected();
        this.graph.render();
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === "a") {
        e.preventDefault();
        this.graph.nodes.forEach(node => this.graph.selectedNodes.add(node));
        this.graph.connections.forEach(conn => this.graph.selectedConnections.add(conn));
        this.graph.updateSelection();
        this.graph.render();
      }
    });
  }

  addNode(type, x, y) {
    const node = new Node(this.nextNodeId++, type, Math.round((x - 10) / 50) * 50, Math.round((y - 10) / 50) * 50);
    this.graph.addNode(node);
    this.graph.render();
  }

  handleNodeClick(node, e) {
    this.graph.selectNode(node, e.ctrlKey || e.metaKey);
    this.graph.render();
  }

  startNodeDrag(node, e) {
    if (!this.graph.selectedNodes.has(node) && !e.ctrlKey && !e.metaKey) {
      this.graph.selectNode(node, false);
    }
    
    this.dragging = node;
    this.dragOffset.x = e.clientX - node.x - 200;
    this.dragOffset.y = e.clientY - node.y;
  }

  startConnection(port) {
    this.connecting = true;
    this.connectionStart = port;
    
    const rect = port.getBoundingClientRect();
    const canvasRect = this.canvas.getBoundingClientRect();
    this.tempLine = {
      startX: rect.left + rect.width / 2 - canvasRect.left,
      startY: rect.top + rect.height / 2 - canvasRect.top,
      endX: rect.left + rect.width / 2 - canvasRect.left,
      endY: rect.top + rect.height / 2 - canvasRect.top
    };
  }

  handlePortClick(port, node) {
    this.graph.selectedNodes.clear();
    this.graph.selectedConnections.clear();
    
    // Select connections to this port
    const connections = this.graph.connections.filter(conn => {
      const portType = port.dataset.portType;
      return (portType === "output" && conn.sourceNode === node) ||
             (portType === "input" && conn.targetNode === node);
    });
    
    connections.forEach(conn => this.graph.selectedConnections.add(conn));
    this.graph.updateSelection();
    this.graph.render();
  }

  drawTempConnection() {
    if (!this.tempLine) return;
    
    this.graph.render();
    const ctx = this.graph.ctx;
    const { startX, startY, endX, endY } = this.tempLine;
    
    ctx.beginPath();
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 2;
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(
      startX + (endX - startX) / 2, startY,
      endX - (endX - startX) / 2, endY,
      endX, endY
    );
    ctx.stroke();
  }

  showNodeConfig(node) {
    const popup = document.getElementById("nodePopup");
    const overlay = document.getElementById("popupOverlay");
    const title = document.getElementById("popupTitle");
    const testField = document.getElementById("testField");
    const dataField = document.getElementById("dataField");
    
    title.textContent = `${node.type} Configuration`;
    testField.value = node.data.test || "";
    dataField.value = node.data.data || "";
    
    overlay.style.display = "block";
    popup.style.display = "block";
    
    const save = () => {
      node.data.test = testField.value;
      node.data.data = dataField.value;
      overlay.style.display = "none";
      popup.style.display = "none";
    };
    
    const cancel = () => {
      overlay.style.display = "none";
      popup.style.display = "none";
    };
    
    document.getElementById("submitBtn").onclick = save;
    document.getElementById("cancelBtn").onclick = cancel;
    overlay.onclick = cancel;
  }

showJSONPopup() {
  const jsonData = this.graph.toJSON();
  const jsonString = JSON.stringify(jsonData, null, 2);
  
  // Validate if the graph is a valid DAG
  const dagValidation = this.validateDAG(jsonData);
  
  // Remove any existing popup
  const existingOverlay = document.getElementById("jsonOverlay");
  if (existingOverlay) {
    existingOverlay.remove();
  }
  
  // Create fresh overlay
  const jsonOverlay = document.createElement("div");
  jsonOverlay.id = "jsonOverlay";
  jsonOverlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    z-index: 1000;
    display: block;
  `;

  // Create fresh popup
  const jsonPopup = document.createElement("div");
  jsonPopup.id = "jsonPopup";
  
  // Content depends on DAG validation
  const content = dagValidation.isValid ? jsonString : dagValidation.message;
  const textareaStyle = dagValidation.isValid ? 
    "color: black; background: white;" : 
    "color: red; background: #fff5f5; border-color: red;";
  
  jsonPopup.innerHTML = `
    <h3 style="margin-top: 0;">Graph ${dagValidation.isValid ? 'JSON' : 'Validation'}</h3>
    <textarea readonly style="
      width: 100%;
      height: 400px;
      font-family: monospace;
      font-size: 12px;
      border: 1px solid #ddd;
      border-radius: 4px;
      padding: 10px;
      resize: vertical;
      box-sizing: border-box;
      ${textareaStyle}
    ">${content}</textarea>
    <div style="margin-top: 15px; text-align: right;">
      <button id="jsonCloseBtn" style="
        padding: 8px 16px;
        background: #007bff;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      ">Close</button>
    </div>
  `;
  
  jsonPopup.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: white;
    border: 1px solid #ccc;
    border-radius: 8px;
    padding: 20px;
    max-width: 600px;
    max-height: 80vh;
    overflow: auto;
    z-index: 1001;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  `;

  jsonOverlay.appendChild(jsonPopup);
  document.body.appendChild(jsonOverlay);

  // Simple close function
  const closePopup = () => {
    jsonOverlay.remove();
  };

  // Add event listeners after elements are in DOM
  setTimeout(() => {
    document.getElementById("jsonCloseBtn").addEventListener("click", closePopup);
    jsonOverlay.addEventListener("click", (e) => {
      if (e.target === jsonOverlay) closePopup();
    });
    
    const escHandler = (e) => {
      if (e.key === "Escape") {
        closePopup();
        document.removeEventListener("keydown", escHandler);
      }
    };
    document.addEventListener("keydown", escHandler);
  }, 0);
}

validateDAG(jsonData) {
  const { nodes, connections } = jsonData;
  
  // Check if there are any nodes
  if (!nodes || nodes.length === 0) {
    return {
      isValid: false,
      message: "Graph Validation Error:\n\nNo nodes found in the graph. A valid DAG must contain at least one node."
    };
  }
  
  // Build adjacency list
  const adjacencyList = new Map();
  const nodeIds = new Set(nodes.map(node => node.id));
  
  // Initialize adjacency list
  nodeIds.forEach(id => adjacencyList.set(id, []));
  
  // Validate connections and build adjacency list
  for (const conn of connections) {
    if (!nodeIds.has(conn.source)) {
      return {
        isValid: false,
        message: `Graph Validation Error:\n\nConnection references non-existent source node with ID: ${conn.source}`
      };
    }
    if (!nodeIds.has(conn.target)) {
      return {
        isValid: false,
        message: `Graph Validation Error:\n\nConnection references non-existent target node with ID: ${conn.target}`
      };
    }
    
    // Check for self-loops
    if (conn.source === conn.target) {
      return {
        isValid: false,
        message: `Graph Validation Error:\n\nSelf-loop detected on node ${conn.source}. DAGs cannot contain self-loops.`
      };
    }
    
    adjacencyList.get(conn.source).push(conn.target);
  }
  
  // Check for cycles using DFS
  const visited = new Set();
  const recursionStack = new Set();
  
  const hasCycleDFS = (nodeId) => {
    visited.add(nodeId);
    recursionStack.add(nodeId);
    
    for (const neighbor of adjacencyList.get(nodeId)) {
      if (!visited.has(neighbor)) {
        if (hasCycleDFS(neighbor)) {
          return true;
        }
      } else if (recursionStack.has(neighbor)) {
        return true; // Back edge found, cycle detected
      }
    }
    
    recursionStack.delete(nodeId);
    return false;
  };
  
  // Check each node for cycles
  for (const nodeId of nodeIds) {
    if (!visited.has(nodeId)) {
      if (hasCycleDFS(nodeId)) {
        return {
          isValid: false,
          message: "Graph Validation Error:\n\nCycle detected in the graph. A valid DAG (Directed Acyclic Graph) cannot contain cycles.\n\nPlease remove connections that create circular dependencies."
        };
      }
    }
  }
  
  // Additional validations can be added here
  
  return {
    isValid: true,
    message: null
  };
}

}

// Initialize
let editor;
document.addEventListener("DOMContentLoaded", () => {
  editor = new NodeEditor();
  editor.graph.render();
});