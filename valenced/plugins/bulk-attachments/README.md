# Bulk Attachments for Valenced

## Install on Android

Refresh [Fluttershy's Valenced repository](https://fluttershy2008-mlp.github.io/lol/valenced/index.json) and search for **Bulk Attachments** in **Browse Plugins**. If you installed 1.0.10 from a file, update to 1.0.11 with the same plugin ID.

In Discord, open **Settings → Valenced → Plugins → gear icon → Advanced → Install from file** and choose the ZIP. Confirm the update, enable **Bulk Attachments**, then reload Discord.

## Send more than 10 photos

1. Tap **+** and select photos in Discord's usual photo grid. The draft can hold up to 100 files.
2. Tap the normal send arrow. Discord sends up to 10 files per message, in order. For 23 photos, the batches are 10, 10 and 3.
3. Your caption and reply go with the first batch. If Discord stops a batch, check the toast and the chat. Unsent files are returned to the draft when possible.

You can also hold **+** and choose **Bulk Attachments** to use Android's Files picker. Pick images or other files and confirm in the upload dialog.

## Add files to a sent message

Long-press one of your own regular or reply messages and tap **Add Attachments**. Pick files and confirm. The original text and files are retained. Each individual message holds up to 10 attachments. Discord's upload-size limits and channel permissions still apply.

## Source

Inspired by [Vencord AddAttachments](https://github.com/Vendicated/Vencord/tree/main/src/plugins/addAttachments) by Lumap and the [Valenced community port](https://github.com/Valenced/valenced-community-plugins/tree/main/plugins/add-attachments) by Wolfie. The Android implementation uses Discord's existing photo picker, composer and uploader.

The complete plugin source is in `source/`. Run `npm ci` in the repository root, then `node valenced/plugins/bulk-attachments/source/build.mjs` to regenerate the plugin script. Use `--check` to verify it. The repository builder adds the shared patcher when creating the install ZIP. The plugin is distributed under GPL-3.0-or-later.
