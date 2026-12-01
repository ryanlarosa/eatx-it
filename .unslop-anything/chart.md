# Chart

Stack: React 18, TypeScript, Vite 5, Tailwind CSS v3, Firebase Firestore & Auth
Platforms: web (desktop IT console + mobile browser for venue visits & staff portal)
Visits: on

## Top tasks
1. Triage and resolve IT tickets, internal tasks, and POS/Supy (Linga & Supy) issues (`/tickets`, `/pos-supy`).
2. Conduct physical venue inventory audits and maintain hardware records including Printer IP/Password (`/venues`, `/assets`).
3. Process 1-item equipment requests through the 7-stage standard procurement workflow (`/requests`, `/request-asset`).

## Users and context
IT admins and technicians (Ryan, Diego) working at desks in Head Office and on mobile/tablets walking restaurant venues; read-only executive management; EATX/Bull&Roo staff and venue supervisors submitting tickets on mobile or desktop.

## Brand
- Color: `#0052CC` corporate blue accent, `#141A24` dark charcoal-navy sidebar, `#F5F7FA` / `#0F141C` canvas, `#172B4D` / `#E6EDF5` primary ink.
- Type: `IBM Plex Sans` UI copy, `IBM Plex Mono` for ticket/request IDs, serial numbers, IPs, and tabular figures.
- Keep: Classic Enterprise Console density, hairline borders, sharp `4px` (`rounded`) corners, z-index hierarchy (`z-30` shell, `z-40` topbar, `z-[70]` primary modals, `z-[80]` confirmation/nested modals).

## Accepted
- `tracked-caps-label` on compact `<th>` table column headers (`11px uppercase`): standard enterprise data-table header convention, decided 2026-12-01.
- Mandatory confirmation modal (`ConfirmModal`) on every destructive action (delete asset, delete venue, delete visit, delete invoice, delete project, delete/offboard employee, revoke sign link, bulk Excel import).

## Off limits
- Business logic, Firestore security rules, and 18-domain Google Workspace allowlist.
- Tickets & Tasks and POS/Supy queues must never allow deletion (only Reject with mandatory reason).
