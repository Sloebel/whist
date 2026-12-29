// A small in-memory stand-in for the Realtime Database, for tests only.
// It has just the calls the app uses. Like the real one, it copies values, drops nulls, sorts keys
// in queries, accepts paths as update keys and tells listeners about changes at once.
type Listener = { path: string[]; read: () => unknown; callback: (snapshot: unknown) => void };

const split = (path: string) => path.split('/').filter(Boolean);
const copy = (value: unknown) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));

export class FakeDatabase {
	private data: any = {};
	private listeners: Listener[] = [];

	reset(data: object) {
		this.data = copy(data);
		this.listeners = [];
	}

	get(path: string) {
		return copy(split(path).reduce((node, key) => node?.[key], this.data));
	}

	update(path: string, values: { [path: string]: unknown }) {
		const changed = Object.keys(values).map(key => split(`${path}/${key}`));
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
			child: (child: string) => this.ref(`${path}/${child}`),
			on: (_event: string, callback: Listener['callback']) => {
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
			update: (values: { [path: string]: unknown }) => this.update(path, values),
			orderByChild: (child: string) => ({
				equalTo: (expected: unknown) => onlyKeys((_key, item) => item?.[child] === expected)
			}),
			orderByKey: () => ({ endAt: (last: string) => onlyKeys(key => key <= last) })
		};
	};

	private write(keys: string[], value: unknown) {
		const last = keys[keys.length - 1];
		const parent = keys.slice(0, -1).reduce((node, key) => (node[key] = node[key] ?? {}), this.data);

		if (value === null) delete parent[last];
		else parent[last] = value;
	}
}
