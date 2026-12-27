# Contributing to VERVE

Thanks for helping! New contributors are welcome, including people making their first open source contribution.

## Pick a task

Start with an open [good first issue](https://github.com/aaryankasaudhan91-dev/VERVE/labels/good%20first%20issue). Comment on it before you begin, so two people don't do the same work. For anything not listed, open an issue first and describe the change.

## Set up

Fork the repository, clone your fork and make a branch:

```bash
git clone https://github.com/<your-username>/VERVE.git
cd VERVE
git switch -c fix/short-description
```

You need Python 3.12 and Node.js 22. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then follow [Running Locally](README.md#running-locally). The README also lists demo accounts.

## Check your change

```bash
pytest backend/tests/test_verve_backend.py -v
cd frontend
npm run build
```

The same checks run on every pull request.

## Open a pull request

- Send it to the `main` branch and write `Fixes #<issue number>` in the description.
- Say what changed and which checks you ran.
- Add before and after screenshots if the change is visible.
- Keep it to one issue. Small pull requests are easier to review.
- Never commit passwords, API keys or `.env` files.

Stuck? Ask on the issue. Contributions are released under the project's [license](LICENSE).
