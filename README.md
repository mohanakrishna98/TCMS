# QA Nexus

QA Nexus is a test case management system (TCMS). Teams use it to plan releases, write and run test cases, track defects, and see how ready a release is.

## How it is organized

```
Workspace          a team and its projects
└── Project        one product or app
    └── Release    one version you test
        ├── Test plan
        ├── Test cases
        └── Defects
```

## Features

| Feature | What you can do |
|---|---|
| Dashboard | See pass rate, active defects and blocked cases, filtered by workspace, project or release |
| Workspaces and team | Create workspaces, add members, and set them as owner, member or viewer |
| Projects and releases | Group testing by product and version; archive and restore old work |
| Test planning | Write a test plan for each release and track its progress |
| Test cases | Write steps and expected results, assign tests, record results, attach images |
| Import and export | Bring in test cases and defects from Excel or CSV, and export them again |
| Defects | Report bugs with severity and priority, link them to test cases, and prompt a re-test when they close |
| Compliance Center | Review the activity log, set the inactivity lock, and view the role matrix |
| Settings | Hide columns, manage members, and create custom roles |
| Profile and privacy | Change your display name, download your data, or delete your account |

## Video guides

Start with the overview, then watch the features you need.

<!--
  To add a video: edit this file on github.com, put the cursor on the empty line
  under its heading, and drag the .mp4 file in. GitHub uploads it and inserts a
  link that shows as a video player. Keep a blank line above and below the link.
-->

### Overview for new users (2:40)

### 1. Getting started (1:09)

### 2. Dashboard (1:01)

### 3. Workspaces and team (1:21)

### 4. Projects and releases (1:17)

### 5. Test planning (1:01)

### 6. Test cases (1:26)

### 7. Import and export (0:56)

### 8. Defects (1:16)

### 9. Compliance Center (1:16)

### 10. Settings and roles (1:05)

### 11. Profile and privacy (0:42)

## Run it locally

You need Node.js 20 or later and a [Supabase](https://supabase.com) project.

1. Install the dependencies:

   ```bash
   npm install
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env.local
   ```

3. In `.env.local`, set these values from your own Supabase project. If you leave them out, the app connects to the default project set in the code.

   | Variable | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | Your Supabase project URL |
   | `VITE_SUPABASE_ANON_KEY` | Your Supabase anon (public) key |

   The web app does not use `SUPABASE_SERVICE_ROLE_KEY`. Never commit it or give it a `VITE_` prefix, which would expose it in the browser.

4. Start the app, then open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

### Database setup

The numbered `.sql` files are run in the Supabase SQL Editor, in order:

1. `01_initial_schema.sql`: main tables, roles, settings, and the new-user trigger
2. `02_current_rls_policies.sql`: row-level security policies
3. `03_add_priority_column.sql`: defect priority

These files do not yet cover everything a **new** Supabase project needs. Before running file 2, create the `teams` and `team_members` tables. The app also expects `isArchived` columns on teams, projects and releases, and the functions `delete_workspace_force`, `delete_project_force` and `delete_release_force`.

The activity log is stored in Firebase Firestore, configured in `firebase-applet-config.json` with rules in `firestore.rules`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server on port 3000 |
| `npm run build` | Build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Check TypeScript types |

## Built with

React 19, TypeScript, Vite, Tailwind CSS, Supabase (sign-in, database, file storage), Firebase Firestore (activity log), and Recharts.

## Project structure

```
src/
├── pages/        one file per screen
├── components/   shared UI such as the layout, dialogs and image upload
├── context/      sign-in, workspace, test data, settings and session lock
├── lib/          Supabase and Firebase clients, audit log, input clean-up
└── types.ts      shared data types
```
