# Contributing to Sequnos

Thank you for your interest in contributing to **Sequnos**! We welcome bug reports, feature ideas, documentation improvements, and pull requests.

## Getting Started

1. **Fork & clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/Sequnos.git
   cd Sequnos
   ```
2. **Install dependencies**:
   ```bash
   npm install
   npx playwright install chromium
   ```
3. **Configure environment**:
   ```bash
   cp .env.example .env.local
   ```
   Add your `NVIDIA_API_KEY` from [build.nvidia.com](https://build.nvidia.com) to `.env.local`.

4. **Run the development server & checks**:
   ```bash
   npm run dev
   npm test
   npx tsc --noEmit
   ```

## Pull Request Guidelines

- Keep PRs focused and scoped to a single feature, fix, or improvement.
- Ensure `npm test`, `npx tsc --noEmit`, and `npm run build` pass before submitting.
- Never commit `.env`, `.env.local`, `*.db`, `~/.sequnos/` data, or any personal API keys/paths.
- Respect LinkedIn safety principles: never bypass the **Ask-Before-Posting** gate or remove rate-limit safeguards.
- Add or update unit tests in `src/lib/**/*.test.ts` for new core logic.

## Reporting Issues

- Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md) template for bugs.
- Use the [Feature Request](.github/ISSUE_TEMPLATE/feature_request.md) template for new ideas.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
