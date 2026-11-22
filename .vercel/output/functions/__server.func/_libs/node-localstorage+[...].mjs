import { i as __require, t as __commonJSMin } from "../_runtime.mjs";
import { t as require_imurmurhash } from "./imurmurhash.mjs";
//#region node_modules/signal-exit/dist/cjs/signals.js
var require_signals = /* @__PURE__ */ __commonJSMin(((exports) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.signals = void 0;
	/**
	* This is not the set of all possible signals.
	*
	* It IS, however, the set of all signals that trigger
	* an exit on either Linux or BSD systems.  Linux is a
	* superset of the signal names supported on BSD, and
	* the unknown signals just fail to register, so we can
	* catch that easily enough.
	*
	* Windows signals are a different set, since there are
	* signals that terminate Windows processes, but don't
	* terminate (or don't even exist) on Posix systems.
	*
	* Don't bother with SIGKILL.  It's uncatchable, which
	* means that we can't fire any callbacks anyway.
	*
	* If a user does happen to register a handler on a non-
	* fatal signal like SIGWINCH or something, and then
	* exit, it'll end up firing `process.emit('exit')`, so
	* the handler will be fired anyway.
	*
	* SIGBUS, SIGFPE, SIGSEGV and SIGILL, when not raised
	* artificially, inherently leave the process in a
	* state from which it is not safe to try and enter JS
	* listeners.
	*/
	exports.signals = [];
	exports.signals.push("SIGHUP", "SIGINT", "SIGTERM");
	if (process.platform !== "win32") exports.signals.push("SIGALRM", "SIGABRT", "SIGVTALRM", "SIGXCPU", "SIGXFSZ", "SIGUSR2", "SIGTRAP", "SIGSYS", "SIGQUIT", "SIGIOT");
	if (process.platform === "linux") exports.signals.push("SIGIO", "SIGPOLL", "SIGPWR", "SIGSTKFLT");
}));
//#endregion
//#region node_modules/signal-exit/dist/cjs/index.js
var require_cjs = /* @__PURE__ */ __commonJSMin(((exports) => {
	var _a;
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.unload = exports.load = exports.onExit = exports.signals = void 0;
	var signals_js_1 = require_signals();
	Object.defineProperty(exports, "signals", {
		enumerable: true,
		get: function() {
			return signals_js_1.signals;
		}
	});
	var processOk = (process) => !!process && typeof process === "object" && typeof process.removeListener === "function" && typeof process.emit === "function" && typeof process.reallyExit === "function" && typeof process.listeners === "function" && typeof process.kill === "function" && typeof process.pid === "number" && typeof process.on === "function";
	var kExitEmitter = Symbol.for("signal-exit emitter");
	var global = globalThis;
	var ObjectDefineProperty = Object.defineProperty.bind(Object);
	var Emitter = class {
		emitted = {
			afterExit: false,
			exit: false
		};
		listeners = {
			afterExit: [],
			exit: []
		};
		count = 0;
		id = Math.random();
		constructor() {
			if (global[kExitEmitter]) return global[kExitEmitter];
			ObjectDefineProperty(global, kExitEmitter, {
				value: this,
				writable: false,
				enumerable: false,
				configurable: false
			});
		}
		on(ev, fn) {
			this.listeners[ev].push(fn);
		}
		removeListener(ev, fn) {
			const list = this.listeners[ev];
			const i = list.indexOf(fn);
			/* c8 ignore start */
			if (i === -1) return;
			/* c8 ignore stop */
			if (i === 0 && list.length === 1) list.length = 0;
			else list.splice(i, 1);
		}
		emit(ev, code, signal) {
			if (this.emitted[ev]) return false;
			this.emitted[ev] = true;
			let ret = false;
			for (const fn of this.listeners[ev]) ret = fn(code, signal) === true || ret;
			if (ev === "exit") ret = this.emit("afterExit", code, signal) || ret;
			return ret;
		}
	};
	var SignalExitBase = class {};
	var signalExitWrap = (handler) => {
		return {
			onExit(cb, opts) {
				return handler.onExit(cb, opts);
			},
			load() {
				return handler.load();
			},
			unload() {
				return handler.unload();
			}
		};
	};
	var SignalExitFallback = class extends SignalExitBase {
		onExit() {
			return () => {};
		}
		load() {}
		unload() {}
	};
	var SignalExit = class extends SignalExitBase {
		/* c8 ignore start */
		#hupSig = process.platform === "win32" ? "SIGINT" : "SIGHUP";
		/* c8 ignore stop */
		#emitter = new Emitter();
		#process;
		#originalProcessEmit;
		#originalProcessReallyExit;
		#sigListeners = {};
		#loaded = false;
		constructor(process) {
			super();
			this.#process = process;
			this.#sigListeners = {};
			for (const sig of signals_js_1.signals) this.#sigListeners[sig] = () => {
				const listeners = this.#process.listeners(sig);
				let { count } = this.#emitter;
				/* c8 ignore start */
				const p = process;
				if (typeof p.__signal_exit_emitter__ === "object" && typeof p.__signal_exit_emitter__.count === "number") count += p.__signal_exit_emitter__.count;
				/* c8 ignore stop */
				if (listeners.length === count) {
					this.unload();
					const ret = this.#emitter.emit("exit", null, sig);
					/* c8 ignore start */
					const s = sig === "SIGHUP" ? this.#hupSig : sig;
					if (!ret) process.kill(process.pid, s);
				}
			};
			this.#originalProcessReallyExit = process.reallyExit;
			this.#originalProcessEmit = process.emit;
		}
		onExit(cb, opts) {
			/* c8 ignore start */
			if (!processOk(this.#process)) return () => {};
			/* c8 ignore stop */
			if (this.#loaded === false) this.load();
			const ev = opts?.alwaysLast ? "afterExit" : "exit";
			this.#emitter.on(ev, cb);
			return () => {
				this.#emitter.removeListener(ev, cb);
				if (this.#emitter.listeners["exit"].length === 0 && this.#emitter.listeners["afterExit"].length === 0) this.unload();
			};
		}
		load() {
			if (this.#loaded) return;
			this.#loaded = true;
			this.#emitter.count += 1;
			for (const sig of signals_js_1.signals) try {
				const fn = this.#sigListeners[sig];
				if (fn) this.#process.on(sig, fn);
			} catch (_) {}
			this.#process.emit = (ev, ...a) => {
				return this.#processEmit(ev, ...a);
			};
			this.#process.reallyExit = (code) => {
				return this.#processReallyExit(code);
			};
		}
		unload() {
			if (!this.#loaded) return;
			this.#loaded = false;
			signals_js_1.signals.forEach((sig) => {
				const listener = this.#sigListeners[sig];
				/* c8 ignore start */
				if (!listener) throw new Error("Listener not defined for signal: " + sig);
				/* c8 ignore stop */
				try {
					this.#process.removeListener(sig, listener);
				} catch (_) {}
				/* c8 ignore stop */
			});
			this.#process.emit = this.#originalProcessEmit;
			this.#process.reallyExit = this.#originalProcessReallyExit;
			this.#emitter.count -= 1;
		}
		#processReallyExit(code) {
			/* c8 ignore start */
			if (!processOk(this.#process)) return 0;
			this.#process.exitCode = code || 0;
			/* c8 ignore stop */
			this.#emitter.emit("exit", this.#process.exitCode, null);
			return this.#originalProcessReallyExit.call(this.#process, this.#process.exitCode);
		}
		#processEmit(ev, ...args) {
			const og = this.#originalProcessEmit;
			if (ev === "exit" && processOk(this.#process)) {
				if (typeof args[0] === "number") this.#process.exitCode = args[0];
				/* c8 ignore start */
				const ret = og.call(this.#process, ev, ...args);
				/* c8 ignore start */
				this.#emitter.emit("exit", this.#process.exitCode, null);
				/* c8 ignore stop */
				return ret;
			} else return og.call(this.#process, ev, ...args);
		}
	};
	var process = globalThis.process;
	_a = signalExitWrap(processOk(process) ? new SignalExit(process) : new SignalExitFallback()), exports.onExit = _a.onExit, exports.load = _a.load, exports.unload = _a.unload;
}));
//#endregion
//#region node_modules/write-file-atomic/lib/index.js
var require_lib = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = writeFile;
	module.exports.sync = writeFileSync;
	module.exports._getTmpname = getTmpname;
	module.exports._cleanupOnExit = cleanupOnExit;
	var fs = __require("fs");
	var MurmurHash3 = require_imurmurhash();
	var { onExit } = require_cjs();
	var path = __require("path");
	var { promisify } = __require("util");
	var activeFiles = {};
	/* istanbul ignore next */
	var threadId = (function getId() {
		try {
			return __require("worker_threads").threadId;
		} catch (e) {
			return 0;
		}
	})();
	var invocations = 0;
	function getTmpname(filename) {
		return filename + "." + MurmurHash3(__filename).hash(String(process.pid)).hash(String(threadId)).hash(String(++invocations)).result();
	}
	function cleanupOnExit(tmpfile) {
		return () => {
			try {
				fs.unlinkSync(typeof tmpfile === "function" ? tmpfile() : tmpfile);
			} catch {}
		};
	}
	function serializeActiveFile(absoluteName) {
		return new Promise((resolve) => {
			if (!activeFiles[absoluteName]) activeFiles[absoluteName] = [];
			activeFiles[absoluteName].push(resolve);
			if (activeFiles[absoluteName].length === 1) resolve();
		});
	}
	function isChownErrOk(err) {
		if (err.code === "ENOSYS") return true;
		if (!process.getuid || process.getuid() !== 0) {
			if (err.code === "EINVAL" || err.code === "EPERM") return true;
		}
		return false;
	}
	async function writeFileAsync(filename, data, options = {}) {
		if (typeof options === "string") options = { encoding: options };
		let fd;
		let tmpfile;
		/* istanbul ignore next -- The closure only gets called when onExit triggers */
		const removeOnExitHandler = onExit(cleanupOnExit(() => tmpfile));
		const absoluteName = path.resolve(filename);
		try {
			await serializeActiveFile(absoluteName);
			const truename = await promisify(fs.realpath)(filename).catch(() => filename);
			tmpfile = getTmpname(truename);
			if (!options.mode || !options.chown) {
				const stats = await promisify(fs.stat)(truename).catch(() => {});
				if (stats) {
					if (options.mode == null) options.mode = stats.mode;
					if (options.chown == null && process.getuid) options.chown = {
						uid: stats.uid,
						gid: stats.gid
					};
				}
			}
			fd = await promisify(fs.open)(tmpfile, "w", options.mode);
			if (options.tmpfileCreated) await options.tmpfileCreated(tmpfile);
			if (ArrayBuffer.isView(data)) await promisify(fs.write)(fd, data, 0, data.length, 0);
			else if (data != null) await promisify(fs.write)(fd, String(data), 0, String(options.encoding || "utf8"));
			if (options.fsync !== false) await promisify(fs.fsync)(fd);
			await promisify(fs.close)(fd);
			fd = null;
			if (options.chown) await promisify(fs.chown)(tmpfile, options.chown.uid, options.chown.gid).catch((err) => {
				if (!isChownErrOk(err)) throw err;
			});
			if (options.mode) await promisify(fs.chmod)(tmpfile, options.mode).catch((err) => {
				if (!isChownErrOk(err)) throw err;
			});
			await promisify(fs.rename)(tmpfile, truename);
		} finally {
			if (fd) await promisify(fs.close)(fd).catch(
				/* istanbul ignore next */
				() => {}
			);
			removeOnExitHandler();
			await promisify(fs.unlink)(tmpfile).catch(() => {});
			activeFiles[absoluteName].shift();
			if (activeFiles[absoluteName].length > 0) activeFiles[absoluteName][0]();
			else delete activeFiles[absoluteName];
		}
	}
	async function writeFile(filename, data, options, callback) {
		if (options instanceof Function) {
			callback = options;
			options = {};
		}
		const promise = writeFileAsync(filename, data, options);
		if (callback) try {
			const result = await promise;
			return callback(result);
		} catch (err) {
			return callback(err);
		}
		return promise;
	}
	function writeFileSync(filename, data, options) {
		if (typeof options === "string") options = { encoding: options };
		else if (!options) options = {};
		try {
			filename = fs.realpathSync(filename);
		} catch (ex) {}
		const tmpfile = getTmpname(filename);
		if (!options.mode || !options.chown) try {
			const stats = fs.statSync(filename);
			options = Object.assign({}, options);
			if (!options.mode) options.mode = stats.mode;
			if (!options.chown && process.getuid) options.chown = {
				uid: stats.uid,
				gid: stats.gid
			};
		} catch (ex) {}
		let fd;
		const cleanup = cleanupOnExit(tmpfile);
		const removeOnExitHandler = onExit(cleanup);
		let threw = true;
		try {
			fd = fs.openSync(tmpfile, "w", options.mode || 438);
			if (options.tmpfileCreated) options.tmpfileCreated(tmpfile);
			if (ArrayBuffer.isView(data)) fs.writeSync(fd, data, 0, data.length, 0);
			else if (data != null) fs.writeSync(fd, String(data), 0, String(options.encoding || "utf8"));
			if (options.fsync !== false) fs.fsyncSync(fd);
			fs.closeSync(fd);
			fd = null;
			if (options.chown) try {
				fs.chownSync(tmpfile, options.chown.uid, options.chown.gid);
			} catch (err) {
				if (!isChownErrOk(err)) throw err;
			}
			if (options.mode) try {
				fs.chmodSync(tmpfile, options.mode);
			} catch (err) {
				if (!isChownErrOk(err)) throw err;
			}
			fs.renameSync(tmpfile, filename);
			threw = false;
		} finally {
			if (fd) try {
				fs.closeSync(fd);
			} catch (ex) {}
			removeOnExitHandler();
			if (threw) cleanup();
		}
	}
}));
//#endregion
//#region node_modules/node-localstorage/LocalStorage.js
var require_LocalStorage = /* @__PURE__ */ __commonJSMin(((exports) => {
	(function() {
		var JSONStorage, KEY_FOR_EMPTY_STRING, LocalStorage, MetaKey, QUOTA_EXCEEDED_ERR, StorageEvent, _emptyDirectory, _escapeKey, _rm, createMap, events, fs, path = __require("path"), writeSync;
		fs = __require("fs");
		events = __require("events");
		writeSync = require_lib().sync;
		KEY_FOR_EMPTY_STRING = "---.EMPTY_STRING.---";
		_emptyDirectory = function(target) {
			var i, len, p, ref = fs.readdirSync(target), results = [];
			for (i = 0, len = ref.length; i < len; i++) {
				p = ref[i];
				results.push(_rm(path.join(target, p)));
			}
			return results;
		};
		_rm = function(target) {
			if (fs.statSync(target).isDirectory()) {
				_emptyDirectory(target);
				return fs.rmdirSync(target);
			} else return fs.unlinkSync(target);
		};
		_escapeKey = function(key) {
			var newKey;
			if (key === "") newKey = KEY_FOR_EMPTY_STRING;
			else newKey = `${key}`;
			return newKey;
		};
		QUOTA_EXCEEDED_ERR = class QUOTA_EXCEEDED_ERR extends Error {
			constructor(message = "Unknown error.") {
				super();
				this.message = message;
				if (Error.captureStackTrace != null) Error.captureStackTrace(this, this.constructor);
				this.name = this.constructor.name;
			}
			toString() {
				return `${this.name}: ${this.message}`;
			}
		};
		StorageEvent = class StorageEvent {
			constructor(key1, oldValue1, newValue1, url, storageArea = "localStorage") {
				this.key = key1;
				this.oldValue = oldValue1;
				this.newValue = newValue1;
				this.url = url;
				this.storageArea = storageArea;
			}
		};
		MetaKey = class MetaKey {
			constructor(key1, index1) {
				this.key = key1;
				this.index = index1;
				if (!(this instanceof MetaKey)) return new MetaKey(this.key, this.index);
			}
		};
		createMap = function() {
			var Map = function() {};
			Map.prototype = Object.create(null);
			return new Map();
		};
		LocalStorage = (function() {
			var instanceMap;
			class LocalStorage extends events.EventEmitter {
				constructor(_location, quota = 5242880) {
					var handler;
					super();
					this._location = _location;
					this.quota = quota;
					if (!(this instanceof LocalStorage)) return new LocalStorage(this._location, this.quota);
					this._location = path.resolve(this._location);
					if (instanceMap[this._location] != null) return instanceMap[this._location];
					this.length = 0;
					this._bytesInUse = 0;
					this._keys = [];
					this._metaKeyMap = createMap();
					this._eventUrl = "pid:" + process.pid;
					this._init();
					this._QUOTA_EXCEEDED_ERR = QUOTA_EXCEEDED_ERR;
					if (typeof Proxy !== "undefined" && Proxy !== null) {
						handler = {
							set: (receiver, key, value) => {
								if (this[key] != null) this[key] = value;
								else this.setItem(key, value);
								return true;
							},
							get: (receiver, key) => {
								if (this[key] != null) return this[key];
								else return this.getItem(key);
							},
							ownKeys: (target) => {
								return this._keys.map(function(k) {
									if (k === KEY_FOR_EMPTY_STRING) return "";
									else return k;
								});
							},
							getOwnPropertyDescriptor: (target, key) => {
								return {
									value: this[key],
									enumerable: true,
									configurable: true
								};
							}
						};
						instanceMap[this._location] = new Proxy(this, handler);
						return instanceMap[this._location];
					}
					instanceMap[this._location] = this;
					return instanceMap[this._location];
				}
				_init() {
					var e, stat;
					try {
						stat = fs.statSync(this._location);
						if (stat != null && !stat.isDirectory()) throw new Error(`A file exists at the location '${this._location}' when trying to create/open localStorage`);
						this._sync();
					} catch (error) {
						e = error;
						if (e.code !== "ENOENT") throw e;
						try {
							fs.mkdirSync(this._location, { recursive: true });
						} catch (error) {
							e = error;
							if (e.code !== "EEXIST") throw e;
						}
					}
				}
				_sync() {
					var _MetaKey, _decodedKey, _keys, i, index, k, len, stat;
					this._bytesInUse = 0;
					this.length = 0;
					_keys = fs.readdirSync(this._location);
					for (index = i = 0, len = _keys.length; i < len; index = ++i) {
						k = _keys[index];
						_decodedKey = decodeURIComponent(k);
						this._keys.push(_decodedKey);
						_MetaKey = new MetaKey(k, index);
						this._metaKeyMap[_decodedKey] = _MetaKey;
						stat = this._getStat(k);
						if ((stat != null ? stat.size : void 0) != null) {
							_MetaKey.size = stat.size;
							this._bytesInUse += stat.size;
						}
					}
					return this.length = _keys.length;
				}
				setItem(key, value) {
					var encodedKey, evnt, existsBeforeSet, filename, hasListeners = this.listenerCount("storage"), metaKey, oldLength, oldValue = null, valueString, valueStringLength;
					if (hasListeners) oldValue = this.getItem(key);
					key = _escapeKey(key);
					encodedKey = encodeURIComponent(key).replace(/[!'()]/g, escape).replace(/\*/g, "%2A");
					filename = path.join(this._location, encodedKey);
					valueString = `${value}`;
					valueStringLength = valueString.length;
					metaKey = this._metaKeyMap[key];
					existsBeforeSet = !!metaKey;
					if (existsBeforeSet) oldLength = metaKey.size;
					else oldLength = 0;
					if (this._bytesInUse - oldLength + valueStringLength > this.quota) throw new QUOTA_EXCEEDED_ERR();
					writeSync(filename, valueString, { encoding: "utf8" });
					if (!existsBeforeSet) {
						metaKey = new MetaKey(encodedKey, this._keys.push(key) - 1);
						metaKey.size = valueStringLength;
						this._metaKeyMap[key] = metaKey;
						this.length += 1;
						this._bytesInUse += valueStringLength;
					}
					if (hasListeners) {
						evnt = new StorageEvent(key, oldValue, value, this._eventUrl);
						return this.emit("storage", evnt);
					}
				}
				getItem(key) {
					var filename, metaKey;
					key = _escapeKey(key);
					metaKey = this._metaKeyMap[key];
					if (!!metaKey) {
						filename = path.join(this._location, metaKey.key);
						return fs.readFileSync(filename, "utf8");
					} else return null;
				}
				_getStat(key) {
					var filename;
					key = _escapeKey(key);
					filename = path.join(this._location, encodeURIComponent(key));
					try {
						return fs.statSync(filename);
					} catch (error) {
						return null;
					}
				}
				removeItem(key) {
					var evnt, filename, hasListeners, k, meta, metaKey, oldValue, ref;
					key = _escapeKey(key);
					metaKey = this._metaKeyMap[key];
					if (!!metaKey) {
						hasListeners = this.listenerCount("storage");
						oldValue = null;
						if (hasListeners) oldValue = this.getItem(key);
						delete this._metaKeyMap[key];
						this.length -= 1;
						this._bytesInUse -= metaKey.size;
						filename = path.join(this._location, metaKey.key);
						this._keys.splice(metaKey.index, 1);
						ref = this._metaKeyMap;
						for (k in ref) {
							ref[k];
							meta = this._metaKeyMap[k];
							if (meta.index > metaKey.index) meta.index -= 1;
						}
						_rm(filename);
						if (hasListeners) {
							evnt = new StorageEvent(key, oldValue, null, this._eventUrl);
							return this.emit("storage", evnt);
						}
					}
				}
				key(n) {
					var rawKey = this._keys[n];
					if (rawKey === KEY_FOR_EMPTY_STRING) return "";
					else return rawKey;
				}
				clear() {
					var evnt;
					_emptyDirectory(this._location);
					this._metaKeyMap = createMap();
					this._keys = [];
					this.length = 0;
					this._bytesInUse = 0;
					if (this.listenerCount("storage")) {
						evnt = new StorageEvent(null, null, null, this._eventUrl);
						return this.emit("storage", evnt);
					}
				}
				_getBytesInUse() {
					return this._bytesInUse;
				}
				_deleteLocation() {
					delete instanceMap[this._location];
					_rm(this._location);
					this._metaKeyMap = {};
					this._keys = [];
					this.length = 0;
					return this._bytesInUse = 0;
				}
			}
			instanceMap = {};
			return LocalStorage;
		}).call(this);
		JSONStorage = class JSONStorage extends LocalStorage {
			setItem(key, value) {
				var newValue = JSON.stringify(value);
				return super.setItem(key, newValue);
			}
			getItem(key) {
				return JSON.parse(super.getItem(key));
			}
		};
		exports.LocalStorage = LocalStorage;
		exports.JSONStorage = JSONStorage;
		exports.QUOTA_EXCEEDED_ERR = QUOTA_EXCEEDED_ERR;
	}).call(exports);
}));
//#endregion
export { require_LocalStorage as t };
