import fs from 'fs';
import path from 'path';

const readRepoFile = (filename: string): string => {
    return fs.readFileSync(path.resolve(__dirname, '../..', filename), 'utf8');
};

const findLastFromIndex = (lines: string[]): number => {
    let lastIndex = -1;
    lines.forEach((line, index) => {
        if (/^FROM\s+/i.test(line)) {
            lastIndex = index;
        }
    });
    return lastIndex;
};

describe('Docker configuration', () => {
    describe('Dockerfile', () => {
        const content = readRepoFile('Dockerfile');
        const lines = content.split(/\r?\n/);

        it('uses fully-qualified Node 22 LTS alpine image without legacy registry or Node 16', () => {
            expect(content).toContain('docker.io/library/node:22-alpine');
            expect(content).not.toContain('registry.jahiduls.mint/');
            expect(content).not.toContain('node:16');
        });

        it('uses a multi-stage build with builder and production stages', () => {
            const fromLines = lines.filter((line) => /^FROM\s+/i.test(line));
            expect(fromLines.length).toBeGreaterThanOrEqual(2);
            expect(content).toMatch(/^FROM\s+.*\s+AS\s+builder$/im);
            expect(content).toMatch(/^FROM\s+.*\s+AS\s+production$/im);
        });

        it('uses pnpm with frozen lockfile and production install instead of yarn', () => {
            expect(content).toContain('pnpm install --frozen-lockfile');
            expect(content).toContain('pnpm install --frozen-lockfile --prod');
            expect(content).toContain('.npmrc');
            expect(content).toContain('pnpm-lock.yaml');
            expect(content).not.toContain('yarn');
        });

        it('runs as non-root node user in the final stage and starts compiled production server directly', () => {
            const lastFromIndex = findLastFromIndex(lines);
            const userIndex = lines.findIndex((line, index) => index > lastFromIndex && line.trim() === 'USER node');
            const cmdIndex = lines.findIndex((line, index) => index > lastFromIndex && line.trim().startsWith('CMD '));

            expect(lastFromIndex).toBeGreaterThan(-1);
            expect(userIndex).toBeGreaterThan(lastFromIndex);
            expect(cmdIndex).toBeGreaterThan(userIndex);
            expect(lines[cmdIndex]).toContain('./dist/src');
            expect(lines[cmdIndex]).toContain('--env=production');
        });
    });

    describe('Dockerfile.dev', () => {
        const content = readRepoFile('Dockerfile.dev');
        const lines = content.split(/\r?\n/);

        it('uses fully-qualified Node 22 LTS alpine image without legacy registry or Node 16', () => {
            expect(content).toContain('docker.io/library/node:22-alpine');
            expect(content).not.toContain('registry.jahiduls.mint/');
            expect(content).not.toContain('node:16');
        });

        it('uses pnpm with frozen lockfile and start:dev script instead of yarn', () => {
            expect(content).toContain('pnpm install --frozen-lockfile');
            expect(content).toContain('pnpm');
            expect(content).toContain('start:dev');
            expect(content).not.toContain('yarn');
        });

        it('runs as non-root node user in the final stage before CMD', () => {
            const lastFromIndex = findLastFromIndex(lines);
            const userIndex = lines.findIndex((line, index) => index > lastFromIndex && line.trim() === 'USER node');
            const cmdIndex = lines.findIndex((line, index) => index > lastFromIndex && line.trim().startsWith('CMD '));

            expect(lastFromIndex).toBeGreaterThan(-1);
            expect(userIndex).toBeGreaterThan(lastFromIndex);
            expect(cmdIndex).toBeGreaterThan(userIndex);
        });
    });

    describe('.dockerignore', () => {
        const entries = readRepoFile('.dockerignore')
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0);

        it('excludes VCS, dependencies, build/coverage artifacts, root env files, and nohup.out', () => {
            expect(entries).toContain('.git');
            expect(entries).toContain('node_modules');
            expect(entries).toContain('dist');
            expect(entries).toContain('coverage');
            expect(entries).toContain('/.env');
            expect(entries).toContain('/*.env');
            expect(entries).toContain('/.env.*');
            expect(entries).toContain('nohup.out');
        });
    });

    describe('docker-compose.yml', () => {
        const content = readRepoFile('docker-compose.yml');

        it('uses unprivileged port 3000 and preserves container node_modules', () => {
            expect(content).toContain('PORT=3000');
            expect(content).not.toContain('PORT=80');
            expect(content).toContain('loadbalancer.server.port=3000');
            expect(content).toContain('/app/node_modules');
        });
    });
});
