  // SPDX-License-Identifier: GPL-3.0-or-later
  // History and persistent alerts both use the native Discord profile sheet.
  async function openProfile(id, context) {
    const isCurrent = () => running && context.run === generation && context.owner === currentUserId();
    if (!isCurrent()) return;
    const opened = await openUserProfile(V, { userId: id }, isCurrent);
    if (!opened && isCurrent()) {
      RN.Alert.alert('Discord profile unavailable', 'Open a profile in Discord chat, then try again.');
    }
  }
