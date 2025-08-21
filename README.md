# Recipe App (SQLite + Express API + Frontend)

## Run Backend
```bash
cd backend
npm i
# Seed DB
node loader.js
# Start API
npm start
# API available at http://localhost:3001
```

## Run Frontend (CDN React + Tailwind)
Just open `frontend/index.html` in your browser (no build step). It calls the API at `http://localhost:3001`.
