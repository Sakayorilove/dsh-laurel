// Package metadata is the sole editable release version source.
import metadata from '../package.json' with { type: 'json' };
export const VERSION = metadata.version;
