# Manchester EduBooks

- `edubooks-web/`: React + Vite frontend, deployed on Vercel
- `backend/`: Django API, deployed on Render

## Run locally

    cd backend
    python -m venv .venv
    .venv\Scripts\pip install -r requirements.txt
    # copy .env.example to .env and fill it in
    .venv\Scripts\python manage.py migrate
    .venv\Scripts\python manage.py runserver

    cd edubooks-web
    npm install
    # copy .env.example to .env
    npm run dev

## Deploy

### 1. Backend on Render
1. Choose **New > Blueprint** and select this repository. Render reads `render.yaml`.
2. Fill in the values it asks for. Copy the database URLs from your local `backend/.env`.
   For `FRONTEND_ORIGINS`, enter the Vercel address, for example `https://edubook.vercel.app`
   (no trailing slash; separate several with commas).
3. Note the service address. If it is not `https://edubook-api.onrender.com`,
   update `edubooks-web/vercel.json` and push again.

### 2. Frontend on Vercel
1. Import this repository.
2. Set **Root Directory** to `edubooks-web`. The framework is Vite.
3. Do not set `VITE_API_URL`. Deploy.
4. If the address differs from what you entered in `FRONTEND_ORIGINS`, correct it on Render.

### Accounts
Accounts live in the app database, so an existing superuser also works in production.
To create one: `python manage.py createsuperuser` (locally, pointed at the same database).
