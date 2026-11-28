import { join } from 'node:path';
import { arch, platform } from 'node:process';
import { fileURLToPath } from 'node:url';

export const NAME = 'Strategist';

const appDirectory = fileURLToPath(new URL(`../out/${NAME}-${platform}-${arch}/`, import.meta.url));

/** The executable of the app that `@electron/packager` writes for this machine. */
export const executablePath =
  platform === 'darwin'
    ? join(appDirectory, `${NAME}.app`, 'Contents', 'MacOS', NAME)
    : join(appDirectory, platform === 'win32' ? `${NAME}.exe` : NAME);
