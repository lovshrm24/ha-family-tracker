# 0.10.0

- See the start time of the current recorded stay separately from the latest phone update. Recover the current visit from available history when upgrading.
- Show nearby street names in the Family panel and on the map using downloaded vector maps. No online geocoder is used.
- Show Walking, Driving or Moving with speed where available. Activity is estimated. Driving can include passengers.
- Support original GPS timestamps from an optional private iPhone sender and km/h readings from compatible OwnTracks trackers. The existing Companion integration stays available.

# 0.9.0

- Kinway is now HA Family Tracker in the app store, sidebar, web interface and new phone notifications. The installation ID, repository, data and links stay the same.
- See a car, walking footprints or other movement with speed in km/h or mph on the Family map. Estimated speeds carry ≈. Movement does not identify the driver.
- Refresh shared positions every two seconds while the map is visible. Animate between recent fixes and clear motion after 30 seconds without a new reading. Actual updates depend on the phone.
- Choose from six color themes per account in Settings. Your choice is included in backups.

# 0.8.0

- Open a full-screen Family map with a pull-up panel on phones and a side panel on larger screens. See people, places and activity, filter map layers and pinch to zoom.
- Choose your own profile photo in Settings. Kinway stores a small thumbnail locally and includes it in encrypted backups. Everyone with access can see it, including when location sharing is paused.
- Tap a pin or family member to focus the map, then choose History. See last reported times and battery readings where available.
- Use Driving for reports and Safety for messages, check-ins and help requests. Notifications still open their specific trips, places or family activity.
- Update the existing installation in place. No dashboard or new map download is required.

# 0.7.0

- Phone alerts describe what happened. Names, custom place names and drive summaries remain optional. Both older privacy modes now describe the activity and distinguish home arrivals and departures.
- Tap a completed drive to open its exact trip in History. Tap an arrival or departure to highlight the member, day and recorded location.
- Open related family activity, current member information, driving events or notification settings from Companion notifications on Android and iPhone.
- Resolve each random link inside Kinway for its intended recipient. Expired, erased or replaced records cannot be opened through an old link.

# 0.6.0

- Choose alerts for each family member under Settings → My notifications. Pick arrivals and departures separately for every selected zone.
- Choose drive starts, completions, speed, braking, acceleration, low battery, stale location, help, check-ins, overdue timers and messages.
- Test your own linked phone and choose private, activity-only or detailed notifications. No blueprint or automation is required.
- Keep existing alerts working until recipients save their own choices. Include saved choices in encrypted backups.

# 0.5.0

- Add trip and member scores, GPS reliability ratings, per-member thresholds and calendar comparisons. Score fields are also in the trip CSV.
- Replay a trip with a speed-colored route and numbered events. Inspect mapped speed limits where offline vector data contains explicit values.
- Keep older Canadian maps readable. Use Update map once to retain available speed tags.
- Publish optional Home Assistant events through the Core API. Each member chooses whether to enable them. Includes an automation blueprint and example template sensors.
- Keep existing settings, history and encrypted backup support. Restoring a backup disables automation sharing until each member opts in again.

# 0.4.0

- Add administrator-only encrypted backup and restore in Settings for transfers between local and GitHub installations on the same Home Assistant server.
- Preview record counts, member access, retention and offline region names. Protect existing data with a recovery download and transactional restore.
- Preserve GPS routes, driving reports, trip roles, messages and phone preferences. Close valid active drives and pause sharing and timers on restore. Reinstall offline maps from Settings.

# 0.3.1

- Install and receive updates through a custom Home Assistant app repository.
- Generate the dashboard button using the installed app ID from Supervisor.
- Preserve the existing local map manager and storage format.

# 0.3.0

- Add in-app map downloads for Canada and other regions.

# 0.2.0

- Add offline street maps, trip overlays and local street matching.

# 0.1.0

- Introduce family location sharing, driving reports, check-ins and access controls.
