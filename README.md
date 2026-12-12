# Roberto Pettinau

Personal academic website. The static site lives in `public/` and needs no build step.

Pushing changes to `public/` on the `gh-pages` branch publishes them to [petitnau.github.io](https://petitnau.github.io/) through GitHub Actions.

## Local preview

From the repository root, run

```sh
python3 -m http.server 8374 --bind 127.0.0.1 --directory public
```

Open [localhost](http://127.0.0.1:8374/).

## Contact

To change the email address, regenerate the constraints with Node.js and commit the updated `public/email-sets.js`.

```sh
node tools/gen-email.js address@example.com
```

The solver runs in the browser. Anyone who can access the site can recover the address.
