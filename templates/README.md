# Templates

Everything here is for you to reuse by hand. None of it is linked from the website, and it is hidden from search engines.

## Files

| File | What it is |
| --- | --- |
| `components.html` | A visual library. Open it in your browser: every section and component of the site shown live, with a **Copy code** button on each. |
| `new-page.html` | A blank page with the header, navbar, theme, fonts and scripts already set up. Copy it into `Pages/` to start a new page. |

## How to use a component

1. Open `templates/components.html` in a browser (double-click it, or visit `/templates/components.html` on your site).
2. Press **Copy code** on the component you want.
3. Paste it inside `<main>` of the page you are editing, and change the text.
4. Make sure the page links the style file listed under **Needs** on that card.

## Good to know

- **Image paths:** the snippets use `../images/...` (for files inside `Pages/`). On a page in the root folder (like `index.html`) remove the `../`.
- **Unique ids:** if you paste the same component twice on one page, change the `id` and the matching `aria-labelledby`.
- **Animation:** the class `reveal` makes a block fade in when scrolled to. Most blocks get it automatically from `script.js`.
- **Alignment:** add `data-align="left|center|right"` to a block to align it.
- **Colors and fonts:** change the variables at the top of `styles.css` (copied at the bottom of the gallery).
- **New page checklist:** add its link to the navbar of the other pages and to `sitemap.xml`, and give it a unique title and description.
- **Delete when you like:** this folder is not used by the site. Removing it changes nothing.
