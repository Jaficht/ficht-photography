# Kay A Ficht, photographs

The live site: **https://jaficht.github.io/ficht-photography/**

Any change saved to the `main` branch goes live by itself, usually within a few minutes. You can do everything below in a web browser, signed in to GitHub with an account that has access to this repository.

## Change a caption

1. Open [`photos.json`](photos.json). Each photograph is one line.
2. Click the pencil (**Edit this file**) at the top right.
3. Click inside the text, press Ctrl+F (Cmd+F on a Mac) and search for the caption you want to change.
4. Change only the words between the quotation marks after `"c":`. For example, change `"c":"Low sun."` to `"c":"Low sun, late November."`
5. Click **Commit changes**, then **Commit changes** again.
6. Wait a few minutes, then reload the site.

The parts of each line you can edit:

| Part | What it is | Example |
| --- | --- | --- |
| `"c"` | Caption | `"c":"Winter Sunset."` |
| `"p"` | Location shown under the caption | `"p":"Maudslay State Park"` |
| `"d"` | Date shown under the caption | `"d":"December 2025"` |
| `"g"` | Place the photo is grouped with. Use one from the list below, or `""` for none | `"g":"Maudslay"` |
| `"s"` | Subjects the photo is grouped with. Use one or more from the list below | `"s":["Trees","Snow"]` |
| `"w"` | Extra words the search bar finds the photo by | `"w":"stone bridge, fog, red leaves"` |

**Places:** Austria, Boston, Chicago, Germany, Japan, Maine, Maudslay, New York, Newburyport, Plum Island, Portsmouth, Sardinia, Texas

**Subjects:** After dark, Birds and animals, Black and white, Cities, Far away, Flowers, Harbors and rivers, Indoors, Low sun, Mountains, Open sky, Paths, People, Sea, Snow, Towns, Trees

Spell places and subjects exactly as they appear here, including capital letters.

**Be careful with these:**

- Keep every quotation mark, comma and bracket. One missing mark stops all the photographs from loading.
- To use a quotation mark inside a caption, type `\"` or use curly quotes: “ ”.
- Don't delete, add or reorder lines. The order matches each caption to its picture.
- Leave the other parts of the line alone. The site uses them for matching, sorting and layout.

## Change the About text

1. Open [`index.html`](index.html) and click the pencil.
2. Find `<dialog id="who"`. The About text is just below it.
3. Change the words between the tags, such as between `<p>` and `</p>`, and leave the tags in place.
4. Click **Commit changes**, then **Commit changes** again.

## New photographs from Instagram

New posts on [@gusteau135](https://www.instagram.com/gusteau135/) are added by themselves. A timer on Kay's Mac starts the check at 10 minutes past every hour while the Mac is awake, and the site updates a few minutes after that. GitHub also has its own schedule for this, but it has not been running reliably. Reload the page to see them. The newest are first in the Archive.

- **What is added:** every photograph in the post, each on its own. Videos and Reels are skipped.
- **Stories:** photographs from stories are added too, and stay on the site after the story ends. Videos are skipped, including photographs that Instagram turned into a video, such as by adding music. A picture the site already has is not added twice. Instagram only shows a story to the site for 24 hours, so one can be missed if no check runs in that time. Search for "story" to find them.
- **One caption per post:** the photographs in a post share its caption and date. They also share its places and subjects, unless a photograph has its own `"g"` and `"s"` on its line. Black and white is worked out for each picture. `"w"` holds words describing the picture, for the search bar. New photographs arrive without them, so search finds those by caption, place, date and subject until you add some.
- **Caption:** the first line of the Instagram caption, without hashtags. Editing the caption on Instagram later does not change the site.
- **Places and subjects:** Instagram does not share a post's location, so these are read from the words and hashtags in the caption, such as `#maudslay` or "sunset". Black and white is recognized from the picture.

These photographs are in [`instagram.json`](instagram.json), not `photos.json`. Edit captions, places and subjects there in the same way. A post's first photograph has the caption on its line; the lines for the rest are named after it, such as `DhVSLsmEflz.2`, and follow whatever you change there. They also hold the rest of the photographs from the original posts, which take their captions from `photos.json`. In this file you *can* delete a line to remove a photograph, as long as the last photograph's line has no comma after it. Deleting a post's first line removes the whole post. Neither comes back, unless someone runs the workflow with **Also add photographs missing from posts** ticked, which can restore the rest of a post. Leave `"since"` and `"stories"` alone: they mark the last post and the last story that were checked.

### Updating as soon as you post (iPhone)

An automation on the phone can start the check each time you leave Instagram. The check then looks every 30 seconds for up to 5 minutes, so a post that is still uploading is caught.

1. Signed in to GitHub as the owner of this repository, [create a fine-grained token](https://github.com/settings/personal-access-tokens/new). Under **Repository access** choose **Only select repositories** and pick this one. Under **Permissions** add **Actions: Read and write**, and nothing else. Copy the token. It stops working on the expiration date you choose.
2. In the Shortcuts app, open **Automation**, add one for **App**, choose **Instagram**, tick **Is Closed** only, and choose **Run Immediately**.
3. Create a new blank automation with one action, **Get Contents of URL**, set to `https://api.github.com/repos/Jaficht/ficht-photography/actions/workflows/instagram.yml/dispatches`. Open its details and set:
   - **Method:** POST
   - **Headers:** `Authorization` with the value `Bearer ` followed by the token, and `Accept` with the value `application/vnd.github+json`
   - **Request Body:** JSON, with a **Text** field `ref` set to `main`, and a **Dictionary** field `inputs` holding a **Boolean** `wait` set to true

Keep the token on the phone only, and don't share the shortcut: the token is inside it.

### Connecting the account (once)

1. In the Instagram app, make sure @gusteau135 is a professional account (Creator or Business). It is a free setting under **Account type and tools**.
2. At [developers.facebook.com](https://developers.facebook.com/apps/), open the **Photo site** app, then **Use cases → Customize → API setup with Unified login**. In step 1 choose the **Photo site read-only** configuration, which only has the `instagram_basic` permission. Under **Generate access tokens**, click **Generate token** next to @gusteau135 and copy the token. Meta sometimes renames these screens.
3. In this repository, open **Settings → Secrets and variables → Actions → New repository secret**. Name it `IG_TOKEN` and paste the token. Never put the token in a file here: this repository is public.
4. Open [Actions → Instagram](https://github.com/Jaficht/ficht-photography/actions/workflows/instagram.yml), click **Run workflow**, then **Run workflow** again.

The token is set not to expire. It can still stop working if access is removed in Meta or Instagram. If that happens, repeat steps 2 and 3.

## Add, replace or remove one of the original photographs

This can't be done in the browser. The pictures are packed together into large sheets (the `thumb` and `full` folders) by a script that isn't in this repository. Ask Gabe to add, replace or remove photographs.

## If something goes wrong

- **New Instagram posts are not appearing:** open [Actions → Instagram](https://github.com/Jaficht/ficht-photography/actions/workflows/instagram.yml). A red mark means the last run failed; click it to see why. If the token has stopped working, repeat steps 2 and 3 above. GitHub also pauses the schedule after 60 days without any change to the repository; click **Enable workflow** to restart it.
- **The change isn't showing:** wait up to 10 minutes, then reload. The [Actions page](https://github.com/Jaficht/ficht-photography/actions) shows whether the update has finished.
- **The site says "The photographs did not load":** the last edit to `photos.json` probably lost a quotation mark or comma. Open the [history of that file](https://github.com/Jaficht/ficht-photography/commits/main/photos.json), click the latest change to see what was different, then edit the file again and put it back.

Earlier versions of every file are kept, so a mistake can always be undone.

---

All photographs © Kay A Ficht
