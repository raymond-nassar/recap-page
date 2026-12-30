// Device settings an earlier version saved and this one no longer reads. None is in any backup or
// restore, so deleting one changes nothing a reader saved.
//
// mrt.readerClosure.dismissed.v1 recorded that Home's reading link notice was closed on this device.
// 6.0.0 removed that notice from Home, and the owner chose "Delete the unused setting on upgrade to
// 6.0.0" (2026-12-28) rather than leave it behind. 5.4.0 reads a missing value as not closed, so a
// reader who goes back to 5.4.0 sees its notice once more, which the owner accepted.
export const RETIRED_DEVICE_KEYS = Object.freeze(['mrt.readerClosure.dismissed.v1']);

// At every start rather than once behind a marker, so a value 5.4.0 saves again after a rollback is
// deleted by the next start of this version with no marker to keep in step. Returns the keys still
// present. Never throws and never tells the reader: a leftover setting costs a few bytes, and a
// warning would read as a problem with their reading.
export function removeRetiredDeviceKeys(storage, keys = RETIRED_DEVICE_KEYS) {
  const left = [];
  for (const key of keys) {
    try {
      if (storage.getItem(key) === null) continue;
      storage.removeItem(key);
      if (storage.getItem(key) !== null) throw new Error('The setting was still saved after removal.');
    } catch (error) {
      left.push(key);
      console.warn(`A retired setting could not be removed: ${key}`, error);
    }
  }
  return left;
}
