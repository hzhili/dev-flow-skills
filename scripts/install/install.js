import path from "node:path";

import {
  PLATFORMS,
  ROOT,
  cursorEntryName,
  defaultDirectory,
  expandDestination,
  loadSkillBundle,
  renderCursorCommand,
  validateSkillSelection,
} from "./entries.js";
import {
  isManagedDirectoryCurrent,
  publishMarkedFile,
  replaceManagedDirectory,
} from "./managed-files.js";

export function installSkills(options = {}) {
  const platform = options.platform;
  if (!PLATFORMS.includes(platform)) {
    throw new Error(`平台必须是 ${PLATFORMS.join("、")}`);
  }
  const root = options.root ?? ROOT;
  const names = validateSkillSelection(options.names ?? []);
  const destination = options.destination
    ? expandDestination(options.destination, { home: options.home })
    : path.resolve(
        defaultDirectory(platform, { env: options.env, home: options.home }),
      );
  const bundles = names.map((name) => ({
    bundle: loadSkillBundle(root, name),
    name,
  }));

  if (platform === "cursor") {
    let changes = 0;
    for (const name of names) {
      if (
        publishMarkedFile(
          destination,
          cursorEntryName(name),
          renderCursorCommand(root, name),
        )
      ) {
        changes += 1;
      }
    }
    return { changes, destination, names, platform };
  }

  let changes = 0;
  for (const { bundle, name } of bundles) {
    const target = path.join(destination, name);
    if (!isManagedDirectoryCurrent(target, bundle.files, bundle.manifest)) {
      replaceManagedDirectory({
        sourceDirectory: bundle.directory,
        files: bundle.files,
        manifest: bundle.manifest,
        target,
      });
      changes += 1;
    }
  }
  return { changes, destination, names, platform };
}
