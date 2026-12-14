# How to use gogh days

A diary that keeps the rooms you visit in gogh, together with your photos. You can open this page anytime from “⚙ → Read guide”.

> [!tip] Just these three steps
> 1. Put the photos you took in gogh into your “queue folder”
> 2. Click “+ Log” at the top right
> 3. Choose the room and log the photos
>
> Until you log something, Home shows the same steps. If you kept your records in Notion, see [[#Moving from Notion]].

**Contents**
- [[#Your first record]]
- [[#Everyday logging]]
- [[#Looking back]]
- [[#Handy features]]
- [[#Troubleshooting]]
- [[#When you need it]]

## Your first record

### Queue folder

〔画像：flow〕

Photos you take in gogh go into this folder first. It starts out named “記録待ち” (“waiting to be logged”). If you started before version 7.4.1, it keeps its old name, “圧縮済み”. The number of photos in it appears next to “+ Log”.

Open the folder with “Open folder” on the “Your first record” card on Home, or on the logging screen. If the folder doesn't exist yet, it's created first. Then drag your photos into it. You can change the folder in “Settings → Queue folder”.

### Log your photos

〔画像：review〕

“+ Log” lists the waiting photos by the day they were taken. All of them start out selected.

1. **Room**: Choose the room with “Choose a room”. For a room you haven't logged before, use “+ Create a new room”.
2. **Photos**: Clear the check at the top left of any photo you don't want to log. “Zoom” shows it larger.
3. **Log**: “Log 3 photos to (room)” adds them to the room's album.

You can also drag photos from your computer onto this screen. To get rid of a photo you don't need, use “Delete this photo” under “⋯” (it goes to the trash, and Undo in the notification brings it back).

### Create a room

A room name is all you need. You can add the room ID, host name, description, and avatars later. You can also create rooms with “+ Create room” on the Rooms tab. Create your own room with “+ Create my room” on My page.

> [!tip] If you make a mistake
> Click “Undo” on the notice that appears after logging. After the notice is gone, open the command palette (⌘P on Mac, Ctrl+P on Windows) and choose “Undo last photo log”. Only the most recent log can be undone.

## Everyday logging

The usual flow is: put photos in the folder → “+ Log” → choose a room → log. If you start from “+ Log visit” on a room page, that room is already chosen (on your own room, it's “+ Log guests”).

- **Visit date**: Comes from the date and time in the photo's file name (for example `20261126143000.webp`). If there's none, the file's modified date is used. If it's wrong, fix it with “⋯ → Change visit date” on the photo.
- **Note**: Write one with “⋯ → Write a note” on the logging screen. After logging, open the date on the room page to add to it.
- **Large photos**: Show ⚠ and the file size (1 MB by default). You can still log them. Change the limit in “Settings → Large photo warning” (0 turns it off).

## Looking back

### Home

〔画像：home〕

1. **Tabs**: Switch between Home, My page, and Rooms.
2. **+ Log**: The number next to it is how many photos are waiting.
3. **Calendar**: Darker days are days you visited more rooms. Click a date to list that day's records on the right.
4. **Recent**: Newest first. Click one to open that room's album.

Photos you marked with a heart (♡) appear at the top. “Edit stat cards” chooses which numbers to show. “Frequently visited” at the bottom is ordered by the number of days you visited.

### Room page

〔画像：room〕

1. **Room ID**: Click to copy it.
2. **+ Log visit**: Log photos, chat logs and videos for this room.
3. **Calendar**: Click a day with records to open that day's album.
4. **Date rows**: Click to open that day's photos and note.
5. **Select**: Select several photos at once (see [[#Select several photos]]).

The “⋯” next to the room name lets you edit the room info, change the cover, or open the room note.

### Viewing photos larger

〔画像：lightbox〕

Click a photo to see it larger.

1. **Previous / Next**: Step through the photos in order.
2. **Favorites**: Add the photo to favorites, or remove it.
3. **Download**: Save it to your computer's Downloads folder.
4. **⋯**: Set as cover, add as avatar, show in Finder (File Explorer on Windows), delete, and more.

### My page

〔画像：mypage〕

1. **Profile**: Click to change your name, icon, and the day you started gogh. With a start day, it shows “Day 123 on gogh”.
2. **My room**: Your own room and the records of people who visited.
3. **My avatars**: The avatars you use in gogh and their outfits.
4. **Makeovers**: Records of how you redecorated your room.

## Handy features

### Select several photos

〔画像：select〕

Click “Select” on a room page's album.

1. **Choose photos**: Click photos to select them. “Select this day” selects all of that day's photos.
2. **Bottom bar**: Download the selected photos (two or more come as a ZIP), move them to another room, add them to favorites, set a cover, or delete them.

Click “Done” when you're finished.

### Search and sort

Type part of a room name, host name, or room ID into the search box on the Rooms tab. Hiragana and katakana, and full-width and half-width characters, all match each other. Choose the order below the search box.

### Chat logs and videos

Chat logs exported from gogh (CSV) and recorded videos (MP4, MOV, WebM) work like photos: put them in the queue folder, or drag them onto the logging screen, and they appear at the top. Files in Downloads can be added with “Choose from Downloads…” under “+ Add”. They're logged to the chosen room, a chat log on the day of its first message and a video on the date in its file name.

On the room page they appear below that day's photos. Click a chat log to read it as a conversation. Messages from your name on My page, or from your avatars' names, appear as yours, on the right. Click a name to switch. Switch to “Table” to see the file as it was exported.

### Keyboard

| Action | Keys |
|---|---|
| Previous / next photo when zoomed | ← → |
| Close the zoomed photo | Esc |
| Download the zoomed photo | ⌘S (Ctrl+S on Windows) |
| Select a range | Shift-click a photo |
| Start selecting | ⌘-click (Ctrl-click on Windows) a photo |
| Delete a photo on the logging screen | Delete |

## Troubleshooting

Settings open from the ⚙ at the top right.

> [!question] I added photos, but “+ Log” shows no number
> Check that you used the same folder as “Settings → Queue folder”. Only JPEG, PNG, and WebP photos can be logged (HEIC is not supported).

> [!question] The visit date is wrong
> Before logging, fix it with “⋯ → Change visit date” on the photo. Right after logging, you can “Undo” and then fix it.

> [!question] A photo stays a gray box
> If it doesn't appear after a moment, check “Settings → Maintenance → Data health check”.

> [!question] A room disappeared from the list
> If a note's properties (the part between the --- lines at the top) are broken, the room is hidden. Open it from “Notes with unreadable properties” in the data health check and fix it.

> [!question] I want to delete a room
> On the room page, open “⋯ → Edit room info” and click “Delete this room” at the bottom. The photos and host notes stay.

> [!question] I found a bug
> “Settings → Maintenance → Diagnostics” has a “Copy” button for the information to paste into a report (it doesn't include room names or file locations).

> [!question] Why are the folders and note headings in Japanese?
> gogh days keeps your records as notes in fixed folders (`部屋` for rooms, `写真` for photos, `ホスト` for hosts) with Japanese property names and headings. They stay the same in English so your notes keep working whichever language you choose.

## When you need it

### Host profile pictures

On a room page, click the host, open “Edit profile”, and enter their Bluesky profile URL. Then “Change image → Update social image” fetches that picture. An X URL is shown as a link only (no picture is fetched).

### Moving from Notion

1. Export your gogh records from Notion as “Markdown & CSV”, then unzip everything (include subpages and images).
2. In “Settings → Migration → Import from Notion”, click “Import”, then use “Choose unzipped folder” to pick the outer folder.
3. When the room list appears, try just one room first with “Import selected rooms”.

## Credits

Twemoji graphics © Twitter, Inc. and other contributors. Licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Source: https://github.com/twitter/twemoji . Artwork rendered from the twemojis distribution into WebP sprite sheets.
