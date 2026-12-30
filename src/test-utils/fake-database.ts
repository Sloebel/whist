// A small in-memory stand-in for the Realtime Database, for tests only.
// It has just the calls the app uses. Like the real one, it copies values, drops nulls, sorts keys
// in queries, accepts paths as update keys and tells listeners about changes at once.
type Listener = { path: string[]; read: () => unknown; callback: (snapshot: unknown) => void };

const split = (path: string) => path.split('/').filter(Boolean);
const copy = (value: unknown) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));

export class FakeDatabase {
	private data: any = {};
	private listeners: Listener[] = [];
	private lastKey = 0;
	// Refuses an update, like the database rules. A test can replace it.
	isAllowed = (_path: string) => true;

	reset(data: object) {
		this.data = copy(data);
		this.listeners = [];
		this.isAllowed = () => true;
	}

	get(path: string) {
		return copy(split(path).reduce((node, key) => node?.[key], this.data));
	}

	update(path: string, values: { [path: string]: unknown }) {
		const changed = Object.keys(values).map(key => split(`${path}/${key}`));

		if (!changed.every(keys => this.isAllowed(keys.join('/')))) return Promise.reject(new Error('PERMISSION_DENIED'));

		changed.forEach((keys, i) => this.write(keys, copy(Object.values(values)[i])));

		const isInside = (a: string[], b: string[]) => b.every((key, i) => a[i] === key);
		this.listeners
			.filter(({ path }) => changed.some(keys => isInside(keys, path) || isInside(path, keys)))
			.forEach(({ read, callback }) => callback(read()));

		return Promise.resolve();
	}

	ref = (path = '', filter = (value: any) => value): any => {
		const read = () => {
			const value = filter(this.get(path));
			return { val: () => value };
		};
		const onlyKeys = (keep: (key: string, item: any) => boolean) =>
			this.ref(path, value => {
				const entries = Object.entries(value || {})
					.filter(([key, item]) => keep(key, item))
					.sort(([a], [b]) => (a < b ? -1 : 1));
				return entries.length ? Object.fromEntries(entries) : null;
			});

		return {
			last: (count: number) =>
				this.ref(path, value => {
					const entries = Object.entries(filter(value) || {}).slice(-count);
					return entries.length ? Object.fromEntries(entries) : null;
				}),
			child: (child: string) => this.ref(`${path}/${child}`),
			key: split(path).pop(),
			on: (event: string, listener: Listener['callback']) => {
				const callback = event === 'value' ? listener : this.childListener(event, listener);
				this.listeners.push({ path: split(path), read, callback });
				callback(read());
				return callback;
			},
			once: (_event: string, callback?: Listener['callback']) => {
				callback?.(read());
				return Promise.resolve(read());
			},
			off: () => {
				this.listeners = this.listeners.filter(listener => listener.path.join('/') !== split(path).join('/'));
			},
			update: (values: { [path: string]: unknown }, onComplete?: (error: Error | null) => void) => {
				const result = this.update(path, values);
				if (!onComplete) return result;
				return result.then(() => onComplete(null), onComplete);
			},
			set: (value: unknown) => this.update('', { [path]: value }),
			remove: () => this.update('', { [path]: null }),
			push: () => ({ key: `new${++this.lastKey}` }),
			onDisconnect: () => ({ remove: () => Promise.resolve(), cancel: () => Promise.resolve() }),
			orderByChild: (child: string) => ({
				equalTo: (expected: unknown) => {
					const query = onlyKeys((_key, item) => item?.[child] === expected);
					return { ...query, limitToLast: (count: number) => query.last(count) };
				}
			}),
			orderByKey: () => ({ endAt: (last: string) => onlyKeys(key => key <= last) })
		};
	};

	// Calls the listener once for every child that was added, or that changed.
	private childListener(event: string, listener: Listener['callback']): Listener['callback'] {
		let before: any = {};

		return snapshot => {
			const now = (snapshot as any).val() || {};
			const isNew = (key: string) => !(key in before);
			const isChanged = (key: string) => !isNew(key) && JSON.stringify(now[key]) !== JSON.stringify(before[key]);
			const keys = Object.keys(now).filter(event === 'child_added' ? isNew : isChanged);

			before = now;
			keys.forEach(key => listener({ val: () => now[key] }));
		};
	}

	private write(keys: string[], value: unknown) {
		const last = keys[keys.length - 1];
		const parent = keys.slice(0, -1).reduce((node, key) => (node[key] = node[key] ?? {}), this.data);

		if (value === null) delete parent[last];
		else parent[last] = value;
	}
}
