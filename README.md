# AlumniConnect — Telangana pilot

A minimal, responsive front-end prototype for a Telangana-focused alumni network.

## Run locally
Open `index.html` in a browser. No build step is required.

## Included in this prototype
- Filterable alumni directory (institution, industry, graduation year, keyword)
- Member profile creation with optional LinkedIn URL field
- Mentorship request and mentor-interest flows
- Jobs / internship opportunity submission
- Groups, events, RSVP-interest and volunteering forms
- Local browser persistence using localStorage
- Responsive layouts and privacy notice

## Data integrity
The initial directory entries are explicitly illustrative demo profiles, not real alumni. No LinkedIn data has been scraped or imported. Members can add their own public LinkedIn URL. A production integration must use an approved LinkedIn API/product and appropriate consent; LinkedIn profile data should not be scraped or bulk-collected.

## Current prototype limitations
This is a front-end demonstration, not a production alumni platform. It has no real authentication, institutional verification, shared database, server-side moderation, email delivery, payment processing, or access-control enforcement. Form submissions remain in the current browser's localStorage. Do not enter sensitive personal information.

## Suggested production architecture
- Authentication: verified email + institution-admin approval / alumni ID workflow
- Database: PostgreSQL with role-based access and audit logs
- Privacy: profile visibility controls; contact details hidden by default
- Integrations: approved LinkedIn sign-in/API where eligible, never scraping
- Operations: moderated opportunity and event submissions, RSVP service, and payment provider for donations
