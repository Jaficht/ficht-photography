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

## Add, replace or remove a photograph

This can't be done in the browser. The pictures are packed together into large sheets (the `thumb` and `full` folders) by a script that isn't in this repository. Ask Gabe to add, replace or remove photographs.

## If something goes wrong

- **The change isn't showing:** wait up to 10 minutes, then reload. The [Actions page](https://github.com/Jaficht/ficht-photography/actions) shows whether the update has finished.
- **The site says "The photographs did not load":** the last edit to `photos.json` probably lost a quotation mark or comma. Open the [history of that file](https://github.com/Jaficht/ficht-photography/commits/main/photos.json), click the latest change to see what was different, then edit the file again and put it back.

Earlier versions of every file are kept, so a mistake can always be undone.

---

All photographs © Kay A Ficht
