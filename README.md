# QA Buddy - Your Test Management Application

QA Buddy is a test case management system (TCMS). Teams use it to plan releases, write and run test cases, track defects, and see how ready a release is.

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

https://github.com/user-attachments/assets/acb549af-e434-483a-9ab5-3de2ad31c490

### 1. Getting started (1:09)

https://github.com/user-attachments/assets/159802e2-a40a-4381-b139-1190fa9a0d69

### 2. Dashboard (1:01)

https://github.com/user-attachments/assets/8c00c49e-8514-48f5-a3d9-1a10140f75e0

### 3. Workspaces and team (1:21)

https://github.com/user-attachments/assets/53e5f019-3f6f-4ab8-b218-84eefc8b147f

### 4. Projects and releases (1:17)

https://github.com/user-attachments/assets/acaabe90-1226-4128-b4b9-c208eb34bd85

### 5. Test planning (1:01)

https://github.com/user-attachments/assets/915065b1-9c1e-4898-bfec-feca73312e48

### 6. Test cases (1:26)

https://github.com/user-attachments/assets/22d70cd7-8c94-4bc4-9788-a4adcf891b1a

### 7. Import and export (0:56)

https://github.com/user-attachments/assets/398b4bf7-9155-40e6-9e54-bf2aa448ce58

### 8. Defects (1:16)

https://github.com/user-attachments/assets/b1e3311d-0fe0-4de9-ad94-3972b3f1baba

### 9. Compliance Center (1:16)

https://github.com/user-attachments/assets/47bfba49-50e3-43e6-8253-8f827fcbd127

### 10. Settings and roles (1:05)

https://github.com/user-attachments/assets/de8f4cdf-2f02-480b-9685-bbfcee44c2b8

### 11. Profile and privacy (0:42)

https://github.com/user-attachments/assets/3d1adc62-1a0b-4a55-9a77-72dc1b47f55b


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
4. `04_workspace_invites.sql`: invites for people who don't have an account yet
5. `05_workspace_roles.sql`: what each workspace role may do, and no automatic admin for new accounts
6. `06_audit_log.sql`: audit log that the database fills in itself, protected with SHA-256
7. `07_secure_delete_functions.sql`: only a workspace's owner or manager may delete its projects and releases
8. `08_workspace_isolation.sql`: roles and settings for each workspace, account deletion, and private images
9. `09_two_step_sign_in.sql`: no data until the code is entered, for everyone who uses two-step sign-in
10. `10_organizations.sql`: organizations with their own admins, who own every workspace in them

### Organizations and roles

Every workspace belongs to an organization. Whoever signs up with an organization name becomes its admin. Admins are Owners of every workspace in the organization, including ones that other people create. On the **Organization** page they manage its name, people, workspaces and other admins. People who are invited to a workspace join its organization as a member.

What someone can do depends on their role in each workspace:

| Role | Can do |
| --- | --- |
| Owner | Everything, including members and settings |
| Member | View and edit projects, releases, test cases and defects |
| Viewer | View only |
| Custom role | Same as Member, limited by the permissions set for it in that workspace's Settings |

These files do not yet cover everything a **new** Supabase project needs. Before running file 2, create the `teams` and `team_members` tables. The app also expects `isArchived` columns on teams, projects and releases, and the function `delete_workspace_force`.

The audit log is stored in Supabase. The database records every data change, and each entry holds a SHA-256 hash that includes the one before it, so a changed or removed entry can be detected. `verify_audit_log()` checks the whole log. Someone with full admin access to the Supabase project could still rebuild it, so keep that access limited and save exports elsewhere.

### Two-step sign-in

People scan a QR code once with an authenticator app, then enter a 6-digit code after their password. Organization admins and workspace owners must set it up the next time they open the app. Everyone else can turn it on in **Profile**, where a second device can also be added as a backup. Supabase needs **Authentication > Multi-Factor > TOTP** switched on, which is the default.

If someone loses their phone and has no backup device, first make sure the request is really from them. Then run this in the Supabase SQL Editor with their email address. They can sign in with their password and set it up again.

```sql
DELETE FROM auth.mfa_factors
WHERE user_id = (SELECT id FROM auth.users WHERE lower(email) = lower('name@example.com'));
```

## Deploy to Render

`render.yaml` describes the app as a free static site.

1. In Render, choose **New > Blueprint**, connect this repository and apply it. Render builds the app and gives it a link. It deploys again after every change to `main`.
2. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to the Render link, and add `<Render link>/**` to **Redirect URLs**.
3. In Supabase, open **Authentication > Emails**. If a template contains a fixed address, replace it with the Render link.

To use another Supabase project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Render and deploy again. Never add the service role key: everything in a static site is public.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server on port 3000 |
| `npm run build` | Build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Check TypeScript types |

## Built with

React 19, TypeScript, Vite, Tailwind CSS, Supabase (sign-in, database, file storage), and Recharts.

## Project structure

```
src/
├── pages/        one file per screen
├── components/   shared UI such as the layout, dialogs and image upload
├── context/      sign-in, workspace, test data, settings and session lock
├── lib/          Supabase client, audit log, input clean-up
└── types.ts      shared data types
```
