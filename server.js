const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();

// Serve static files from root directory (for HTML, CSS, JS)
app.use(express.static(__dirname));

// Parse JSON with larger limit for content
app.use(express.json({ limit: "2mb" }));

app.post("/api/commit", (req, res) => {
  try {
    const { file, path: jsonPath, value } = req.body;

    if (!file || !value) {
      return res.status(400).json({ error: "Missing file or value" });
    }

    // File path comes as 'data/content/...' or 'data/recipes/...'
    // Resolve relative to project root
    const filePath = path.join(__dirname, file);

    // Security: prevent directory traversal
    const realPath = path.resolve(filePath);
    const rootPath = path.resolve(__dirname);
    if (!realPath.startsWith(rootPath)) {
      return res.status(403).json({ error: "Path traversal not allowed" });
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: `File not found: ${file}` });
    }

    // Load and parse JSON
    let data;
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      data = JSON.parse(content);
    } catch (e) {
      return res.status(400).json({ error: `Failed to parse JSON: ${e.message}` });
    }

    // Apply update using path array
    if (jsonPath && Array.isArray(jsonPath) && jsonPath.length > 0) {
      let target = data;

      // Navigate to the block object using the entire path
      for (let i = 0; i < jsonPath.length; i++) {
        const key = jsonPath[i];
        if (!(key in target)) {
          return res.status(400).json({ error: `Invalid path: missing key '${key}' at index ${i}` });
        }
        target = target[key];
      }

      // Verify we have a block object with the expected field
      if (typeof target !== "object" || target === null) {
        return res.status(400).json({ error: `Cannot update: target at path is not an object` });
      }

      // Handle JSON-based updates
      if (req.body.isJSON) {
        const blockType = req.body.type;
        // For checklist, table, image, value is already parsed
        switch (blockType) {
          case 'checklist':
            // value is the items array
            if (Array.isArray(value)) {
              target.items = value;
            }
            break;
          case 'table':
            // value has { headers, rows }
            if (value.headers) target.headers = value.headers;
            if (value.rows) target.rows = value.rows;
            break;
          case 'image':
            // value has { alt, caption }
            if (value.alt !== undefined) target.alt = value.alt;
            if (value.caption !== undefined) target.caption = value.caption;
            break;
          default:
            return res.status(400).json({ error: `Unknown JSON block type: ${blockType}` });
        }
      } else {
        // Map block type to field name for string-based updates
        const blockType = req.body.type;
        const fieldMap = {
          'intro': 'text',
          'paragraph': 'text',
          'callout': 'text',
          'quote': 'text',
          'section': 'content',
          'subsection': 'title',
          'list': 'heading',
          'spacer': 'height'
        };

        const field = fieldMap[blockType];
        if (!field) {
          return res.status(400).json({ error: `Unknown block type: ${blockType}` });
        }

        // Update the specific field in the block
        target[field] = value;
      }
    } else {
      // No path provided - update root (only for simple string/number values)
      return res.status(400).json({ error: "Missing or invalid path array" });
    }

    // Write back to file with pretty formatting
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n");

    res.json({ ok: true, message: `Updated ${file}` });
  } catch (error) {
    console.error("Commit error:", error);
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Commit server running on http://localhost:${PORT}`);
  console.log(`Edit blocks by clicking on them in the browser`);
});