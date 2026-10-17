var InsForgeSDK = (function (exports) {
    'use strict';

    var util;
    (function (util) {
        util.assertEqual = (_) => { };
        function assertIs(_arg) { }
        util.assertIs = assertIs;
        function assertNever(_x) {
            throw new Error();
        }
        util.assertNever = assertNever;
        util.arrayToEnum = (items) => {
            const obj = {};
            for (const item of items) {
                obj[item] = item;
            }
            return obj;
        };
        util.getValidEnumValues = (obj) => {
            const validKeys = util.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
            const filtered = {};
            for (const k of validKeys) {
                filtered[k] = obj[k];
            }
            return util.objectValues(filtered);
        };
        util.objectValues = (obj) => {
            return util.objectKeys(obj).map(function (e) {
                return obj[e];
            });
        };
        util.objectKeys = typeof Object.keys === "function" // eslint-disable-line ban/ban
            ? (obj) => Object.keys(obj) // eslint-disable-line ban/ban
            : (object) => {
                const keys = [];
                for (const key in object) {
                    if (Object.prototype.hasOwnProperty.call(object, key)) {
                        keys.push(key);
                    }
                }
                return keys;
            };
        util.find = (arr, checker) => {
            for (const item of arr) {
                if (checker(item))
                    return item;
            }
            return undefined;
        };
        util.isInteger = typeof Number.isInteger === "function"
            ? (val) => Number.isInteger(val) // eslint-disable-line ban/ban
            : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
        function joinValues(array, separator = " | ") {
            return array.map((val) => (typeof val === "string" ? `'${val}'` : val)).join(separator);
        }
        util.joinValues = joinValues;
        util.jsonStringifyReplacer = (_, value) => {
            if (typeof value === "bigint") {
                return value.toString();
            }
            return value;
        };
    })(util || (util = {}));
    var objectUtil;
    (function (objectUtil) {
        objectUtil.mergeShapes = (first, second) => {
            return {
                ...first,
                ...second, // second overwrites first
            };
        };
    })(objectUtil || (objectUtil = {}));
    const ZodParsedType = util.arrayToEnum([
        "string",
        "nan",
        "number",
        "integer",
        "float",
        "boolean",
        "date",
        "bigint",
        "symbol",
        "function",
        "undefined",
        "null",
        "array",
        "object",
        "unknown",
        "promise",
        "void",
        "never",
        "map",
        "set",
    ]);
    const getParsedType = (data) => {
        const t = typeof data;
        switch (t) {
            case "undefined":
                return ZodParsedType.undefined;
            case "string":
                return ZodParsedType.string;
            case "number":
                return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
            case "boolean":
                return ZodParsedType.boolean;
            case "function":
                return ZodParsedType.function;
            case "bigint":
                return ZodParsedType.bigint;
            case "symbol":
                return ZodParsedType.symbol;
            case "object":
                if (Array.isArray(data)) {
                    return ZodParsedType.array;
                }
                if (data === null) {
                    return ZodParsedType.null;
                }
                if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
                    return ZodParsedType.promise;
                }
                if (typeof Map !== "undefined" && data instanceof Map) {
                    return ZodParsedType.map;
                }
                if (typeof Set !== "undefined" && data instanceof Set) {
                    return ZodParsedType.set;
                }
                if (typeof Date !== "undefined" && data instanceof Date) {
                    return ZodParsedType.date;
                }
                return ZodParsedType.object;
            default:
                return ZodParsedType.unknown;
        }
    };

    const ZodIssueCode = util.arrayToEnum([
        "invalid_type",
        "invalid_literal",
        "custom",
        "invalid_union",
        "invalid_union_discriminator",
        "invalid_enum_value",
        "unrecognized_keys",
        "invalid_arguments",
        "invalid_return_type",
        "invalid_date",
        "invalid_string",
        "too_small",
        "too_big",
        "invalid_intersection_types",
        "not_multiple_of",
        "not_finite",
    ]);
    class ZodError extends Error {
        get errors() {
            return this.issues;
        }
        constructor(issues) {
            super();
            this.issues = [];
            this.addIssue = (sub) => {
                this.issues = [...this.issues, sub];
            };
            this.addIssues = (subs = []) => {
                this.issues = [...this.issues, ...subs];
            };
            const actualProto = new.target.prototype;
            if (Object.setPrototypeOf) {
                // eslint-disable-next-line ban/ban
                Object.setPrototypeOf(this, actualProto);
            }
            else {
                this.__proto__ = actualProto;
            }
            this.name = "ZodError";
            this.issues = issues;
        }
        format(_mapper) {
            const mapper = _mapper ||
                function (issue) {
                    return issue.message;
                };
            const fieldErrors = { _errors: [] };
            const processError = (error) => {
                for (const issue of error.issues) {
                    if (issue.code === "invalid_union") {
                        issue.unionErrors.map(processError);
                    }
                    else if (issue.code === "invalid_return_type") {
                        processError(issue.returnTypeError);
                    }
                    else if (issue.code === "invalid_arguments") {
                        processError(issue.argumentsError);
                    }
                    else if (issue.path.length === 0) {
                        fieldErrors._errors.push(mapper(issue));
                    }
                    else {
                        let curr = fieldErrors;
                        let i = 0;
                        while (i < issue.path.length) {
                            const el = issue.path[i];
                            const terminal = i === issue.path.length - 1;
                            if (!terminal) {
                                curr[el] = curr[el] || { _errors: [] };
                                // if (typeof el === "string") {
                                //   curr[el] = curr[el] || { _errors: [] };
                                // } else if (typeof el === "number") {
                                //   const errorArray: any = [];
                                //   errorArray._errors = [];
                                //   curr[el] = curr[el] || errorArray;
                                // }
                            }
                            else {
                                curr[el] = curr[el] || { _errors: [] };
                                curr[el]._errors.push(mapper(issue));
                            }
                            curr = curr[el];
                            i++;
                        }
                    }
                }
            };
            processError(this);
            return fieldErrors;
        }
        static assert(value) {
            if (!(value instanceof ZodError)) {
                throw new Error(`Not a ZodError: ${value}`);
            }
        }
        toString() {
            return this.message;
        }
        get message() {
            return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
        }
        get isEmpty() {
            return this.issues.length === 0;
        }
        flatten(mapper = (issue) => issue.message) {
            const fieldErrors = {};
            const formErrors = [];
            for (const sub of this.issues) {
                if (sub.path.length > 0) {
                    const firstEl = sub.path[0];
                    fieldErrors[firstEl] = fieldErrors[firstEl] || [];
                    fieldErrors[firstEl].push(mapper(sub));
                }
                else {
                    formErrors.push(mapper(sub));
                }
            }
            return { formErrors, fieldErrors };
        }
        get formErrors() {
            return this.flatten();
        }
    }
    ZodError.create = (issues) => {
        const error = new ZodError(issues);
        return error;
    };

    const errorMap = (issue, _ctx) => {
        let message;
        switch (issue.code) {
            case ZodIssueCode.invalid_type:
                if (issue.received === ZodParsedType.undefined) {
                    message = "Required";
                }
                else {
                    message = `Expected ${issue.expected}, received ${issue.received}`;
                }
                break;
            case ZodIssueCode.invalid_literal:
                message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
                break;
            case ZodIssueCode.unrecognized_keys:
                message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
                break;
            case ZodIssueCode.invalid_union:
                message = `Invalid input`;
                break;
            case ZodIssueCode.invalid_union_discriminator:
                message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
                break;
            case ZodIssueCode.invalid_enum_value:
                message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
                break;
            case ZodIssueCode.invalid_arguments:
                message = `Invalid function arguments`;
                break;
            case ZodIssueCode.invalid_return_type:
                message = `Invalid function return type`;
                break;
            case ZodIssueCode.invalid_date:
                message = `Invalid date`;
                break;
            case ZodIssueCode.invalid_string:
                if (typeof issue.validation === "object") {
                    if ("includes" in issue.validation) {
                        message = `Invalid input: must include "${issue.validation.includes}"`;
                        if (typeof issue.validation.position === "number") {
                            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
                        }
                    }
                    else if ("startsWith" in issue.validation) {
                        message = `Invalid input: must start with "${issue.validation.startsWith}"`;
                    }
                    else if ("endsWith" in issue.validation) {
                        message = `Invalid input: must end with "${issue.validation.endsWith}"`;
                    }
                    else {
                        util.assertNever(issue.validation);
                    }
                }
                else if (issue.validation !== "regex") {
                    message = `Invalid ${issue.validation}`;
                }
                else {
                    message = "Invalid";
                }
                break;
            case ZodIssueCode.too_small:
                if (issue.type === "array")
                    message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
                else if (issue.type === "string")
                    message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
                else if (issue.type === "number")
                    message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
                else if (issue.type === "bigint")
                    message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
                else if (issue.type === "date")
                    message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
                else
                    message = "Invalid input";
                break;
            case ZodIssueCode.too_big:
                if (issue.type === "array")
                    message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
                else if (issue.type === "string")
                    message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
                else if (issue.type === "number")
                    message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
                else if (issue.type === "bigint")
                    message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
                else if (issue.type === "date")
                    message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
                else
                    message = "Invalid input";
                break;
            case ZodIssueCode.custom:
                message = `Invalid input`;
                break;
            case ZodIssueCode.invalid_intersection_types:
                message = `Intersection results could not be merged`;
                break;
            case ZodIssueCode.not_multiple_of:
                message = `Number must be a multiple of ${issue.multipleOf}`;
                break;
            case ZodIssueCode.not_finite:
                message = "Number must be finite";
                break;
            default:
                message = _ctx.defaultError;
                util.assertNever(issue);
        }
        return { message };
    };

    let overrideErrorMap = errorMap;
    function getErrorMap() {
        return overrideErrorMap;
    }

    const makeIssue = (params) => {
        const { data, path, errorMaps, issueData } = params;
        const fullPath = [...path, ...(issueData.path || [])];
        const fullIssue = {
            ...issueData,
            path: fullPath,
        };
        if (issueData.message !== undefined) {
            return {
                ...issueData,
                path: fullPath,
                message: issueData.message,
            };
        }
        let errorMessage = "";
        const maps = errorMaps
            .filter((m) => !!m)
            .slice()
            .reverse();
        for (const map of maps) {
            errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
        }
        return {
            ...issueData,
            path: fullPath,
            message: errorMessage,
        };
    };
    function addIssueToContext(ctx, issueData) {
        const overrideMap = getErrorMap();
        const issue = makeIssue({
            issueData: issueData,
            data: ctx.data,
            path: ctx.path,
            errorMaps: [
                ctx.common.contextualErrorMap, // contextual error map is first priority
                ctx.schemaErrorMap, // then schema-bound map if available
                overrideMap, // then global override map
                overrideMap === errorMap ? undefined : errorMap, // then global default map
            ].filter((x) => !!x),
        });
        ctx.common.issues.push(issue);
    }
    class ParseStatus {
        constructor() {
            this.value = "valid";
        }
        dirty() {
            if (this.value === "valid")
                this.value = "dirty";
        }
        abort() {
            if (this.value !== "aborted")
                this.value = "aborted";
        }
        static mergeArray(status, results) {
            const arrayValue = [];
            for (const s of results) {
                if (s.status === "aborted")
                    return INVALID;
                if (s.status === "dirty")
                    status.dirty();
                arrayValue.push(s.value);
            }
            return { status: status.value, value: arrayValue };
        }
        static async mergeObjectAsync(status, pairs) {
            const syncPairs = [];
            for (const pair of pairs) {
                const key = await pair.key;
                const value = await pair.value;
                syncPairs.push({
                    key,
                    value,
                });
            }
            return ParseStatus.mergeObjectSync(status, syncPairs);
        }
        static mergeObjectSync(status, pairs) {
            const finalObject = {};
            for (const pair of pairs) {
                const { key, value } = pair;
                if (key.status === "aborted")
                    return INVALID;
                if (value.status === "aborted")
                    return INVALID;
                if (key.status === "dirty")
                    status.dirty();
                if (value.status === "dirty")
                    status.dirty();
                if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
                    finalObject[key.value] = value.value;
                }
            }
            return { status: status.value, value: finalObject };
        }
    }
    const INVALID = Object.freeze({
        status: "aborted",
    });
    const DIRTY = (value) => ({ status: "dirty", value });
    const OK = (value) => ({ status: "valid", value });
    const isAborted = (x) => x.status === "aborted";
    const isDirty = (x) => x.status === "dirty";
    const isValid = (x) => x.status === "valid";
    const isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

    var errorUtil;
    (function (errorUtil) {
        errorUtil.errToObj = (message) => typeof message === "string" ? { message } : message || {};
        // biome-ignore lint:
        errorUtil.toString = (message) => typeof message === "string" ? message : message?.message;
    })(errorUtil || (errorUtil = {}));

    class ParseInputLazyPath {
        constructor(parent, value, path, key) {
            this._cachedPath = [];
            this.parent = parent;
            this.data = value;
            this._path = path;
            this._key = key;
        }
        get path() {
            if (!this._cachedPath.length) {
                if (Array.isArray(this._key)) {
                    this._cachedPath.push(...this._path, ...this._key);
                }
                else {
                    this._cachedPath.push(...this._path, this._key);
                }
            }
            return this._cachedPath;
        }
    }
    const handleResult = (ctx, result) => {
        if (isValid(result)) {
            return { success: true, data: result.value };
        }
        else {
            if (!ctx.common.issues.length) {
                throw new Error("Validation failed but no issues detected.");
            }
            return {
                success: false,
                get error() {
                    if (this._error)
                        return this._error;
                    const error = new ZodError(ctx.common.issues);
                    this._error = error;
                    return this._error;
                },
            };
        }
    };
    function processCreateParams(params) {
        if (!params)
            return {};
        const { errorMap, invalid_type_error, required_error, description } = params;
        if (errorMap && (invalid_type_error || required_error)) {
            throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
        }
        if (errorMap)
            return { errorMap: errorMap, description };
        const customMap = (iss, ctx) => {
            const { message } = params;
            if (iss.code === "invalid_enum_value") {
                return { message: message ?? ctx.defaultError };
            }
            if (typeof ctx.data === "undefined") {
                return { message: message ?? required_error ?? ctx.defaultError };
            }
            if (iss.code !== "invalid_type")
                return { message: ctx.defaultError };
            return { message: message ?? invalid_type_error ?? ctx.defaultError };
        };
        return { errorMap: customMap, description };
    }
    class ZodType {
        get description() {
            return this._def.description;
        }
        _getType(input) {
            return getParsedType(input.data);
        }
        _getOrReturnCtx(input, ctx) {
            return (ctx || {
                common: input.parent.common,
                data: input.data,
                parsedType: getParsedType(input.data),
                schemaErrorMap: this._def.errorMap,
                path: input.path,
                parent: input.parent,
            });
        }
        _processInputParams(input) {
            return {
                status: new ParseStatus(),
                ctx: {
                    common: input.parent.common,
                    data: input.data,
                    parsedType: getParsedType(input.data),
                    schemaErrorMap: this._def.errorMap,
                    path: input.path,
                    parent: input.parent,
                },
            };
        }
        _parseSync(input) {
            const result = this._parse(input);
            if (isAsync(result)) {
                throw new Error("Synchronous parse encountered promise.");
            }
            return result;
        }
        _parseAsync(input) {
            const result = this._parse(input);
            return Promise.resolve(result);
        }
        parse(data, params) {
            const result = this.safeParse(data, params);
            if (result.success)
                return result.data;
            throw result.error;
        }
        safeParse(data, params) {
            const ctx = {
                common: {
                    issues: [],
                    async: params?.async ?? false,
                    contextualErrorMap: params?.errorMap,
                },
                path: params?.path || [],
                schemaErrorMap: this._def.errorMap,
                parent: null,
                data,
                parsedType: getParsedType(data),
            };
            const result = this._parseSync({ data, path: ctx.path, parent: ctx });
            return handleResult(ctx, result);
        }
        "~validate"(data) {
            const ctx = {
                common: {
                    issues: [],
                    async: !!this["~standard"].async,
                },
                path: [],
                schemaErrorMap: this._def.errorMap,
                parent: null,
                data,
                parsedType: getParsedType(data),
            };
            if (!this["~standard"].async) {
                try {
                    const result = this._parseSync({ data, path: [], parent: ctx });
                    return isValid(result)
                        ? {
                            value: result.value,
                        }
                        : {
                            issues: ctx.common.issues,
                        };
                }
                catch (err) {
                    if (err?.message?.toLowerCase()?.includes("encountered")) {
                        this["~standard"].async = true;
                    }
                    ctx.common = {
                        issues: [],
                        async: true,
                    };
                }
            }
            return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result)
                ? {
                    value: result.value,
                }
                : {
                    issues: ctx.common.issues,
                });
        }
        async parseAsync(data, params) {
            const result = await this.safeParseAsync(data, params);
            if (result.success)
                return result.data;
            throw result.error;
        }
        async safeParseAsync(data, params) {
            const ctx = {
                common: {
                    issues: [],
                    contextualErrorMap: params?.errorMap,
                    async: true,
                },
                path: params?.path || [],
                schemaErrorMap: this._def.errorMap,
                parent: null,
                data,
                parsedType: getParsedType(data),
            };
            const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
            const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
            return handleResult(ctx, result);
        }
        refine(check, message) {
            const getIssueProperties = (val) => {
                if (typeof message === "string" || typeof message === "undefined") {
                    return { message };
                }
                else if (typeof message === "function") {
                    return message(val);
                }
                else {
                    return message;
                }
            };
            return this._refinement((val, ctx) => {
                const result = check(val);
                const setError = () => ctx.addIssue({
                    code: ZodIssueCode.custom,
                    ...getIssueProperties(val),
                });
                if (typeof Promise !== "undefined" && result instanceof Promise) {
                    return result.then((data) => {
                        if (!data) {
                            setError();
                            return false;
                        }
                        else {
                            return true;
                        }
                    });
                }
                if (!result) {
                    setError();
                    return false;
                }
                else {
                    return true;
                }
            });
        }
        refinement(check, refinementData) {
            return this._refinement((val, ctx) => {
                if (!check(val)) {
                    ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
                    return false;
                }
                else {
                    return true;
                }
            });
        }
        _refinement(refinement) {
            return new ZodEffects({
                schema: this,
                typeName: ZodFirstPartyTypeKind.ZodEffects,
                effect: { type: "refinement", refinement },
            });
        }
        superRefine(refinement) {
            return this._refinement(refinement);
        }
        constructor(def) {
            /** Alias of safeParseAsync */
            this.spa = this.safeParseAsync;
            this._def = def;
            this.parse = this.parse.bind(this);
            this.safeParse = this.safeParse.bind(this);
            this.parseAsync = this.parseAsync.bind(this);
            this.safeParseAsync = this.safeParseAsync.bind(this);
            this.spa = this.spa.bind(this);
            this.refine = this.refine.bind(this);
            this.refinement = this.refinement.bind(this);
            this.superRefine = this.superRefine.bind(this);
            this.optional = this.optional.bind(this);
            this.nullable = this.nullable.bind(this);
            this.nullish = this.nullish.bind(this);
            this.array = this.array.bind(this);
            this.promise = this.promise.bind(this);
            this.or = this.or.bind(this);
            this.and = this.and.bind(this);
            this.transform = this.transform.bind(this);
            this.brand = this.brand.bind(this);
            this.default = this.default.bind(this);
            this.catch = this.catch.bind(this);
            this.describe = this.describe.bind(this);
            this.pipe = this.pipe.bind(this);
            this.readonly = this.readonly.bind(this);
            this.isNullable = this.isNullable.bind(this);
            this.isOptional = this.isOptional.bind(this);
            this["~standard"] = {
                version: 1,
                vendor: "zod",
                validate: (data) => this["~validate"](data),
            };
        }
        optional() {
            return ZodOptional.create(this, this._def);
        }
        nullable() {
            return ZodNullable.create(this, this._def);
        }
        nullish() {
            return this.nullable().optional();
        }
        array() {
            return ZodArray.create(this);
        }
        promise() {
            return ZodPromise.create(this, this._def);
        }
        or(option) {
            return ZodUnion.create([this, option], this._def);
        }
        and(incoming) {
            return ZodIntersection.create(this, incoming, this._def);
        }
        transform(transform) {
            return new ZodEffects({
                ...processCreateParams(this._def),
                schema: this,
                typeName: ZodFirstPartyTypeKind.ZodEffects,
                effect: { type: "transform", transform },
            });
        }
        default(def) {
            const defaultValueFunc = typeof def === "function" ? def : () => def;
            return new ZodDefault({
                ...processCreateParams(this._def),
                innerType: this,
                defaultValue: defaultValueFunc,
                typeName: ZodFirstPartyTypeKind.ZodDefault,
            });
        }
        brand() {
            return new ZodBranded({
                typeName: ZodFirstPartyTypeKind.ZodBranded,
                type: this,
                ...processCreateParams(this._def),
            });
        }
        catch(def) {
            const catchValueFunc = typeof def === "function" ? def : () => def;
            return new ZodCatch({
                ...processCreateParams(this._def),
                innerType: this,
                catchValue: catchValueFunc,
                typeName: ZodFirstPartyTypeKind.ZodCatch,
            });
        }
        describe(description) {
            const This = this.constructor;
            return new This({
                ...this._def,
                description,
            });
        }
        pipe(target) {
            return ZodPipeline.create(this, target);
        }
        readonly() {
            return ZodReadonly.create(this);
        }
        isOptional() {
            return this.safeParse(undefined).success;
        }
        isNullable() {
            return this.safeParse(null).success;
        }
    }
    const cuidRegex = /^c[^\s-]{8,}$/i;
    const cuid2Regex = /^[0-9a-z]+$/;
    const ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
    // const uuidRegex =
    //   /^([a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[a-f0-9]{4}-[a-f0-9]{12}|00000000-0000-0000-0000-000000000000)$/i;
    const uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
    const nanoidRegex = /^[a-z0-9_-]{21}$/i;
    const jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
    const durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
    // from https://stackoverflow.com/a/46181/1550155
    // old version: too slow, didn't support unicode
    // const emailRegex = /^((([a-z]|\d|[!#\$%&'\*\+\-\/=\?\^_`{\|}~]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])+(\.([a-z]|\d|[!#\$%&'\*\+\-\/=\?\^_`{\|}~]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])+)*)|((\x22)((((\x20|\x09)*(\x0d\x0a))?(\x20|\x09)+)?(([\x01-\x08\x0b\x0c\x0e-\x1f\x7f]|\x21|[\x23-\x5b]|[\x5d-\x7e]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(\\([\x01-\x09\x0b\x0c\x0d-\x7f]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF]))))*(((\x20|\x09)*(\x0d\x0a))?(\x20|\x09)+)?(\x22)))@((([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])([a-z]|\d|-|\.|_|~|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])*([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])))\.)+(([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])([a-z]|\d|-|\.|_|~|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])*([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])))$/i;
    //old email regex
    // const emailRegex = /^(([^<>()[\].,;:\s@"]+(\.[^<>()[\].,;:\s@"]+)*)|(".+"))@((?!-)([^<>()[\].,;:\s@"]+\.)+[^<>()[\].,;:\s@"]{1,})[^-<>()[\].,;:\s@"]$/i;
    // eslint-disable-next-line
    // const emailRegex =
    //   /^(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[(((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\.){3}((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\])|(\[IPv6:(([a-f0-9]{1,4}:){7}|::([a-f0-9]{1,4}:){0,6}|([a-f0-9]{1,4}:){1}:([a-f0-9]{1,4}:){0,5}|([a-f0-9]{1,4}:){2}:([a-f0-9]{1,4}:){0,4}|([a-f0-9]{1,4}:){3}:([a-f0-9]{1,4}:){0,3}|([a-f0-9]{1,4}:){4}:([a-f0-9]{1,4}:){0,2}|([a-f0-9]{1,4}:){5}:([a-f0-9]{1,4}:){0,1})([a-f0-9]{1,4}|(((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\.){3}((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2})))\])|([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])*(\.[A-Za-z]{2,})+))$/;
    // const emailRegex =
    //   /^[a-zA-Z0-9\.\!\#\$\%\&\'\*\+\/\=\?\^\_\`\{\|\}\~\-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    // const emailRegex =
    //   /^(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?|\[(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?|[a-z0-9-]*[a-z0-9]:(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21-\x5a\x53-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])+)\])$/i;
    const emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
    // const emailRegex =
    //   /^[a-z0-9.!#$%&’*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9\-]+)*$/i;
    // from https://thekevinscott.com/emojis-in-javascript/#writing-a-regular-expression
    const _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
    let emojiRegex;
    // faster, simpler, safer
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
    const ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
    // const ipv6Regex =
    // /^(([a-f0-9]{1,4}:){7}|::([a-f0-9]{1,4}:){0,6}|([a-f0-9]{1,4}:){1}:([a-f0-9]{1,4}:){0,5}|([a-f0-9]{1,4}:){2}:([a-f0-9]{1,4}:){0,4}|([a-f0-9]{1,4}:){3}:([a-f0-9]{1,4}:){0,3}|([a-f0-9]{1,4}:){4}:([a-f0-9]{1,4}:){0,2}|([a-f0-9]{1,4}:){5}:([a-f0-9]{1,4}:){0,1})([a-f0-9]{1,4}|(((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\.){3}((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2})))$/;
    const ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
    const ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
    // https://stackoverflow.com/questions/7860392/determine-if-string-is-in-base64-using-javascript
    const base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
    // https://base64.guru/standards/base64url
    const base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
    // simple
    // const dateRegexSource = `\\d{4}-\\d{2}-\\d{2}`;
    // no leap year validation
    // const dateRegexSource = `\\d{4}-((0[13578]|10|12)-31|(0[13-9]|1[0-2])-30|(0[1-9]|1[0-2])-(0[1-9]|1\\d|2\\d))`;
    // with leap year validation
    const dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
    const dateRegex = new RegExp(`^${dateRegexSource}$`);
    function timeRegexSource(args) {
        let secondsRegexSource = `[0-5]\\d`;
        if (args.precision) {
            secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
        }
        else if (args.precision == null) {
            secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
        }
        const secondsQuantifier = args.precision ? "+" : "?"; // require seconds if precision is nonzero
        return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
    }
    function timeRegex(args) {
        return new RegExp(`^${timeRegexSource(args)}$`);
    }
    // Adapted from https://stackoverflow.com/a/3143231
    function datetimeRegex(args) {
        let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
        const opts = [];
        opts.push(args.local ? `Z?` : `Z`);
        if (args.offset)
            opts.push(`([+-]\\d{2}:?\\d{2})`);
        regex = `${regex}(${opts.join("|")})`;
        return new RegExp(`^${regex}$`);
    }
    function isValidIP(ip, version) {
        if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
            return true;
        }
        if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
            return true;
        }
        return false;
    }
    function isValidJWT(jwt, alg) {
        if (!jwtRegex.test(jwt))
            return false;
        try {
            const [header] = jwt.split(".");
            if (!header)
                return false;
            // Convert base64url to base64
            const base64 = header
                .replace(/-/g, "+")
                .replace(/_/g, "/")
                .padEnd(header.length + ((4 - (header.length % 4)) % 4), "=");
            const decoded = JSON.parse(atob(base64));
            if (typeof decoded !== "object" || decoded === null)
                return false;
            if ("typ" in decoded && decoded?.typ !== "JWT")
                return false;
            if (!decoded.alg)
                return false;
            if (alg && decoded.alg !== alg)
                return false;
            return true;
        }
        catch {
            return false;
        }
    }
    function isValidCidr(ip, version) {
        if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
            return true;
        }
        if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
            return true;
        }
        return false;
    }
    class ZodString extends ZodType {
        _parse(input) {
            if (this._def.coerce) {
                input.data = String(input.data);
            }
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.string) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.string,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const status = new ParseStatus();
            let ctx = undefined;
            for (const check of this._def.checks) {
                if (check.kind === "min") {
                    if (input.data.length < check.value) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_small,
                            minimum: check.value,
                            type: "string",
                            inclusive: true,
                            exact: false,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "max") {
                    if (input.data.length > check.value) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_big,
                            maximum: check.value,
                            type: "string",
                            inclusive: true,
                            exact: false,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "length") {
                    const tooBig = input.data.length > check.value;
                    const tooSmall = input.data.length < check.value;
                    if (tooBig || tooSmall) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        if (tooBig) {
                            addIssueToContext(ctx, {
                                code: ZodIssueCode.too_big,
                                maximum: check.value,
                                type: "string",
                                inclusive: true,
                                exact: true,
                                message: check.message,
                            });
                        }
                        else if (tooSmall) {
                            addIssueToContext(ctx, {
                                code: ZodIssueCode.too_small,
                                minimum: check.value,
                                type: "string",
                                inclusive: true,
                                exact: true,
                                message: check.message,
                            });
                        }
                        status.dirty();
                    }
                }
                else if (check.kind === "email") {
                    if (!emailRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "email",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "emoji") {
                    if (!emojiRegex) {
                        emojiRegex = new RegExp(_emojiRegex, "u");
                    }
                    if (!emojiRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "emoji",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "uuid") {
                    if (!uuidRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "uuid",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "nanoid") {
                    if (!nanoidRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "nanoid",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "cuid") {
                    if (!cuidRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "cuid",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "cuid2") {
                    if (!cuid2Regex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "cuid2",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "ulid") {
                    if (!ulidRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "ulid",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "url") {
                    try {
                        new URL(input.data);
                    }
                    catch {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "url",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "regex") {
                    check.regex.lastIndex = 0;
                    const testResult = check.regex.test(input.data);
                    if (!testResult) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "regex",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "trim") {
                    input.data = input.data.trim();
                }
                else if (check.kind === "includes") {
                    if (!input.data.includes(check.value, check.position)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: { includes: check.value, position: check.position },
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "toLowerCase") {
                    input.data = input.data.toLowerCase();
                }
                else if (check.kind === "toUpperCase") {
                    input.data = input.data.toUpperCase();
                }
                else if (check.kind === "startsWith") {
                    if (!input.data.startsWith(check.value)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: { startsWith: check.value },
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "endsWith") {
                    if (!input.data.endsWith(check.value)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: { endsWith: check.value },
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "datetime") {
                    const regex = datetimeRegex(check);
                    if (!regex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: "datetime",
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "date") {
                    const regex = dateRegex;
                    if (!regex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: "date",
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "time") {
                    const regex = timeRegex(check);
                    if (!regex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_string,
                            validation: "time",
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "duration") {
                    if (!durationRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "duration",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "ip") {
                    if (!isValidIP(input.data, check.version)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "ip",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "jwt") {
                    if (!isValidJWT(input.data, check.alg)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "jwt",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "cidr") {
                    if (!isValidCidr(input.data, check.version)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "cidr",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "base64") {
                    if (!base64Regex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "base64",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "base64url") {
                    if (!base64urlRegex.test(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            validation: "base64url",
                            code: ZodIssueCode.invalid_string,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else {
                    util.assertNever(check);
                }
            }
            return { status: status.value, value: input.data };
        }
        _regex(regex, validation, message) {
            return this.refinement((data) => regex.test(data), {
                validation,
                code: ZodIssueCode.invalid_string,
                ...errorUtil.errToObj(message),
            });
        }
        _addCheck(check) {
            return new ZodString({
                ...this._def,
                checks: [...this._def.checks, check],
            });
        }
        email(message) {
            return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
        }
        url(message) {
            return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
        }
        emoji(message) {
            return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
        }
        uuid(message) {
            return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
        }
        nanoid(message) {
            return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
        }
        cuid(message) {
            return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
        }
        cuid2(message) {
            return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
        }
        ulid(message) {
            return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
        }
        base64(message) {
            return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
        }
        base64url(message) {
            // base64url encoding is a modification of base64 that can safely be used in URLs and filenames
            return this._addCheck({
                kind: "base64url",
                ...errorUtil.errToObj(message),
            });
        }
        jwt(options) {
            return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
        }
        ip(options) {
            return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
        }
        cidr(options) {
            return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
        }
        datetime(options) {
            if (typeof options === "string") {
                return this._addCheck({
                    kind: "datetime",
                    precision: null,
                    offset: false,
                    local: false,
                    message: options,
                });
            }
            return this._addCheck({
                kind: "datetime",
                precision: typeof options?.precision === "undefined" ? null : options?.precision,
                offset: options?.offset ?? false,
                local: options?.local ?? false,
                ...errorUtil.errToObj(options?.message),
            });
        }
        date(message) {
            return this._addCheck({ kind: "date", message });
        }
        time(options) {
            if (typeof options === "string") {
                return this._addCheck({
                    kind: "time",
                    precision: null,
                    message: options,
                });
            }
            return this._addCheck({
                kind: "time",
                precision: typeof options?.precision === "undefined" ? null : options?.precision,
                ...errorUtil.errToObj(options?.message),
            });
        }
        duration(message) {
            return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
        }
        regex(regex, message) {
            return this._addCheck({
                kind: "regex",
                regex: regex,
                ...errorUtil.errToObj(message),
            });
        }
        includes(value, options) {
            return this._addCheck({
                kind: "includes",
                value: value,
                position: options?.position,
                ...errorUtil.errToObj(options?.message),
            });
        }
        startsWith(value, message) {
            return this._addCheck({
                kind: "startsWith",
                value: value,
                ...errorUtil.errToObj(message),
            });
        }
        endsWith(value, message) {
            return this._addCheck({
                kind: "endsWith",
                value: value,
                ...errorUtil.errToObj(message),
            });
        }
        min(minLength, message) {
            return this._addCheck({
                kind: "min",
                value: minLength,
                ...errorUtil.errToObj(message),
            });
        }
        max(maxLength, message) {
            return this._addCheck({
                kind: "max",
                value: maxLength,
                ...errorUtil.errToObj(message),
            });
        }
        length(len, message) {
            return this._addCheck({
                kind: "length",
                value: len,
                ...errorUtil.errToObj(message),
            });
        }
        /**
         * Equivalent to `.min(1)`
         */
        nonempty(message) {
            return this.min(1, errorUtil.errToObj(message));
        }
        trim() {
            return new ZodString({
                ...this._def,
                checks: [...this._def.checks, { kind: "trim" }],
            });
        }
        toLowerCase() {
            return new ZodString({
                ...this._def,
                checks: [...this._def.checks, { kind: "toLowerCase" }],
            });
        }
        toUpperCase() {
            return new ZodString({
                ...this._def,
                checks: [...this._def.checks, { kind: "toUpperCase" }],
            });
        }
        get isDatetime() {
            return !!this._def.checks.find((ch) => ch.kind === "datetime");
        }
        get isDate() {
            return !!this._def.checks.find((ch) => ch.kind === "date");
        }
        get isTime() {
            return !!this._def.checks.find((ch) => ch.kind === "time");
        }
        get isDuration() {
            return !!this._def.checks.find((ch) => ch.kind === "duration");
        }
        get isEmail() {
            return !!this._def.checks.find((ch) => ch.kind === "email");
        }
        get isURL() {
            return !!this._def.checks.find((ch) => ch.kind === "url");
        }
        get isEmoji() {
            return !!this._def.checks.find((ch) => ch.kind === "emoji");
        }
        get isUUID() {
            return !!this._def.checks.find((ch) => ch.kind === "uuid");
        }
        get isNANOID() {
            return !!this._def.checks.find((ch) => ch.kind === "nanoid");
        }
        get isCUID() {
            return !!this._def.checks.find((ch) => ch.kind === "cuid");
        }
        get isCUID2() {
            return !!this._def.checks.find((ch) => ch.kind === "cuid2");
        }
        get isULID() {
            return !!this._def.checks.find((ch) => ch.kind === "ulid");
        }
        get isIP() {
            return !!this._def.checks.find((ch) => ch.kind === "ip");
        }
        get isCIDR() {
            return !!this._def.checks.find((ch) => ch.kind === "cidr");
        }
        get isBase64() {
            return !!this._def.checks.find((ch) => ch.kind === "base64");
        }
        get isBase64url() {
            // base64url encoding is a modification of base64 that can safely be used in URLs and filenames
            return !!this._def.checks.find((ch) => ch.kind === "base64url");
        }
        get minLength() {
            let min = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "min") {
                    if (min === null || ch.value > min)
                        min = ch.value;
                }
            }
            return min;
        }
        get maxLength() {
            let max = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "max") {
                    if (max === null || ch.value < max)
                        max = ch.value;
                }
            }
            return max;
        }
    }
    ZodString.create = (params) => {
        return new ZodString({
            checks: [],
            typeName: ZodFirstPartyTypeKind.ZodString,
            coerce: params?.coerce ?? false,
            ...processCreateParams(params),
        });
    };
    // https://stackoverflow.com/questions/3966484/why-does-modulus-operator-return-fractional-number-in-javascript/31711034#31711034
    function floatSafeRemainder(val, step) {
        const valDecCount = (val.toString().split(".")[1] || "").length;
        const stepDecCount = (step.toString().split(".")[1] || "").length;
        const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
        const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
        const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
        return (valInt % stepInt) / 10 ** decCount;
    }
    class ZodNumber extends ZodType {
        constructor() {
            super(...arguments);
            this.min = this.gte;
            this.max = this.lte;
            this.step = this.multipleOf;
        }
        _parse(input) {
            if (this._def.coerce) {
                input.data = Number(input.data);
            }
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.number) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.number,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            let ctx = undefined;
            const status = new ParseStatus();
            for (const check of this._def.checks) {
                if (check.kind === "int") {
                    if (!util.isInteger(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.invalid_type,
                            expected: "integer",
                            received: "float",
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "min") {
                    const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
                    if (tooSmall) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_small,
                            minimum: check.value,
                            type: "number",
                            inclusive: check.inclusive,
                            exact: false,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "max") {
                    const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
                    if (tooBig) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_big,
                            maximum: check.value,
                            type: "number",
                            inclusive: check.inclusive,
                            exact: false,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "multipleOf") {
                    if (floatSafeRemainder(input.data, check.value) !== 0) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.not_multiple_of,
                            multipleOf: check.value,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "finite") {
                    if (!Number.isFinite(input.data)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.not_finite,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else {
                    util.assertNever(check);
                }
            }
            return { status: status.value, value: input.data };
        }
        gte(value, message) {
            return this.setLimit("min", value, true, errorUtil.toString(message));
        }
        gt(value, message) {
            return this.setLimit("min", value, false, errorUtil.toString(message));
        }
        lte(value, message) {
            return this.setLimit("max", value, true, errorUtil.toString(message));
        }
        lt(value, message) {
            return this.setLimit("max", value, false, errorUtil.toString(message));
        }
        setLimit(kind, value, inclusive, message) {
            return new ZodNumber({
                ...this._def,
                checks: [
                    ...this._def.checks,
                    {
                        kind,
                        value,
                        inclusive,
                        message: errorUtil.toString(message),
                    },
                ],
            });
        }
        _addCheck(check) {
            return new ZodNumber({
                ...this._def,
                checks: [...this._def.checks, check],
            });
        }
        int(message) {
            return this._addCheck({
                kind: "int",
                message: errorUtil.toString(message),
            });
        }
        positive(message) {
            return this._addCheck({
                kind: "min",
                value: 0,
                inclusive: false,
                message: errorUtil.toString(message),
            });
        }
        negative(message) {
            return this._addCheck({
                kind: "max",
                value: 0,
                inclusive: false,
                message: errorUtil.toString(message),
            });
        }
        nonpositive(message) {
            return this._addCheck({
                kind: "max",
                value: 0,
                inclusive: true,
                message: errorUtil.toString(message),
            });
        }
        nonnegative(message) {
            return this._addCheck({
                kind: "min",
                value: 0,
                inclusive: true,
                message: errorUtil.toString(message),
            });
        }
        multipleOf(value, message) {
            return this._addCheck({
                kind: "multipleOf",
                value: value,
                message: errorUtil.toString(message),
            });
        }
        finite(message) {
            return this._addCheck({
                kind: "finite",
                message: errorUtil.toString(message),
            });
        }
        safe(message) {
            return this._addCheck({
                kind: "min",
                inclusive: true,
                value: Number.MIN_SAFE_INTEGER,
                message: errorUtil.toString(message),
            })._addCheck({
                kind: "max",
                inclusive: true,
                value: Number.MAX_SAFE_INTEGER,
                message: errorUtil.toString(message),
            });
        }
        get minValue() {
            let min = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "min") {
                    if (min === null || ch.value > min)
                        min = ch.value;
                }
            }
            return min;
        }
        get maxValue() {
            let max = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "max") {
                    if (max === null || ch.value < max)
                        max = ch.value;
                }
            }
            return max;
        }
        get isInt() {
            return !!this._def.checks.find((ch) => ch.kind === "int" || (ch.kind === "multipleOf" && util.isInteger(ch.value)));
        }
        get isFinite() {
            let max = null;
            let min = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
                    return true;
                }
                else if (ch.kind === "min") {
                    if (min === null || ch.value > min)
                        min = ch.value;
                }
                else if (ch.kind === "max") {
                    if (max === null || ch.value < max)
                        max = ch.value;
                }
            }
            return Number.isFinite(min) && Number.isFinite(max);
        }
    }
    ZodNumber.create = (params) => {
        return new ZodNumber({
            checks: [],
            typeName: ZodFirstPartyTypeKind.ZodNumber,
            coerce: params?.coerce || false,
            ...processCreateParams(params),
        });
    };
    class ZodBigInt extends ZodType {
        constructor() {
            super(...arguments);
            this.min = this.gte;
            this.max = this.lte;
        }
        _parse(input) {
            if (this._def.coerce) {
                try {
                    input.data = BigInt(input.data);
                }
                catch {
                    return this._getInvalidInput(input);
                }
            }
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.bigint) {
                return this._getInvalidInput(input);
            }
            let ctx = undefined;
            const status = new ParseStatus();
            for (const check of this._def.checks) {
                if (check.kind === "min") {
                    const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
                    if (tooSmall) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_small,
                            type: "bigint",
                            minimum: check.value,
                            inclusive: check.inclusive,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "max") {
                    const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
                    if (tooBig) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_big,
                            type: "bigint",
                            maximum: check.value,
                            inclusive: check.inclusive,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "multipleOf") {
                    if (input.data % check.value !== BigInt(0)) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.not_multiple_of,
                            multipleOf: check.value,
                            message: check.message,
                        });
                        status.dirty();
                    }
                }
                else {
                    util.assertNever(check);
                }
            }
            return { status: status.value, value: input.data };
        }
        _getInvalidInput(input) {
            const ctx = this._getOrReturnCtx(input);
            addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_type,
                expected: ZodParsedType.bigint,
                received: ctx.parsedType,
            });
            return INVALID;
        }
        gte(value, message) {
            return this.setLimit("min", value, true, errorUtil.toString(message));
        }
        gt(value, message) {
            return this.setLimit("min", value, false, errorUtil.toString(message));
        }
        lte(value, message) {
            return this.setLimit("max", value, true, errorUtil.toString(message));
        }
        lt(value, message) {
            return this.setLimit("max", value, false, errorUtil.toString(message));
        }
        setLimit(kind, value, inclusive, message) {
            return new ZodBigInt({
                ...this._def,
                checks: [
                    ...this._def.checks,
                    {
                        kind,
                        value,
                        inclusive,
                        message: errorUtil.toString(message),
                    },
                ],
            });
        }
        _addCheck(check) {
            return new ZodBigInt({
                ...this._def,
                checks: [...this._def.checks, check],
            });
        }
        positive(message) {
            return this._addCheck({
                kind: "min",
                value: BigInt(0),
                inclusive: false,
                message: errorUtil.toString(message),
            });
        }
        negative(message) {
            return this._addCheck({
                kind: "max",
                value: BigInt(0),
                inclusive: false,
                message: errorUtil.toString(message),
            });
        }
        nonpositive(message) {
            return this._addCheck({
                kind: "max",
                value: BigInt(0),
                inclusive: true,
                message: errorUtil.toString(message),
            });
        }
        nonnegative(message) {
            return this._addCheck({
                kind: "min",
                value: BigInt(0),
                inclusive: true,
                message: errorUtil.toString(message),
            });
        }
        multipleOf(value, message) {
            return this._addCheck({
                kind: "multipleOf",
                value,
                message: errorUtil.toString(message),
            });
        }
        get minValue() {
            let min = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "min") {
                    if (min === null || ch.value > min)
                        min = ch.value;
                }
            }
            return min;
        }
        get maxValue() {
            let max = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "max") {
                    if (max === null || ch.value < max)
                        max = ch.value;
                }
            }
            return max;
        }
    }
    ZodBigInt.create = (params) => {
        return new ZodBigInt({
            checks: [],
            typeName: ZodFirstPartyTypeKind.ZodBigInt,
            coerce: params?.coerce ?? false,
            ...processCreateParams(params),
        });
    };
    class ZodBoolean extends ZodType {
        _parse(input) {
            if (this._def.coerce) {
                input.data = Boolean(input.data);
            }
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.boolean) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.boolean,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return OK(input.data);
        }
    }
    ZodBoolean.create = (params) => {
        return new ZodBoolean({
            typeName: ZodFirstPartyTypeKind.ZodBoolean,
            coerce: params?.coerce || false,
            ...processCreateParams(params),
        });
    };
    class ZodDate extends ZodType {
        _parse(input) {
            if (this._def.coerce) {
                input.data = new Date(input.data);
            }
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.date) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.date,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            if (Number.isNaN(input.data.getTime())) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_date,
                });
                return INVALID;
            }
            const status = new ParseStatus();
            let ctx = undefined;
            for (const check of this._def.checks) {
                if (check.kind === "min") {
                    if (input.data.getTime() < check.value) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_small,
                            message: check.message,
                            inclusive: true,
                            exact: false,
                            minimum: check.value,
                            type: "date",
                        });
                        status.dirty();
                    }
                }
                else if (check.kind === "max") {
                    if (input.data.getTime() > check.value) {
                        ctx = this._getOrReturnCtx(input, ctx);
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.too_big,
                            message: check.message,
                            inclusive: true,
                            exact: false,
                            maximum: check.value,
                            type: "date",
                        });
                        status.dirty();
                    }
                }
                else {
                    util.assertNever(check);
                }
            }
            return {
                status: status.value,
                value: new Date(input.data.getTime()),
            };
        }
        _addCheck(check) {
            return new ZodDate({
                ...this._def,
                checks: [...this._def.checks, check],
            });
        }
        min(minDate, message) {
            return this._addCheck({
                kind: "min",
                value: minDate.getTime(),
                message: errorUtil.toString(message),
            });
        }
        max(maxDate, message) {
            return this._addCheck({
                kind: "max",
                value: maxDate.getTime(),
                message: errorUtil.toString(message),
            });
        }
        get minDate() {
            let min = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "min") {
                    if (min === null || ch.value > min)
                        min = ch.value;
                }
            }
            return min != null ? new Date(min) : null;
        }
        get maxDate() {
            let max = null;
            for (const ch of this._def.checks) {
                if (ch.kind === "max") {
                    if (max === null || ch.value < max)
                        max = ch.value;
                }
            }
            return max != null ? new Date(max) : null;
        }
    }
    ZodDate.create = (params) => {
        return new ZodDate({
            checks: [],
            coerce: params?.coerce || false,
            typeName: ZodFirstPartyTypeKind.ZodDate,
            ...processCreateParams(params),
        });
    };
    class ZodSymbol extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.symbol) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.symbol,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return OK(input.data);
        }
    }
    ZodSymbol.create = (params) => {
        return new ZodSymbol({
            typeName: ZodFirstPartyTypeKind.ZodSymbol,
            ...processCreateParams(params),
        });
    };
    class ZodUndefined extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.undefined) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.undefined,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return OK(input.data);
        }
    }
    ZodUndefined.create = (params) => {
        return new ZodUndefined({
            typeName: ZodFirstPartyTypeKind.ZodUndefined,
            ...processCreateParams(params),
        });
    };
    class ZodNull extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.null) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.null,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return OK(input.data);
        }
    }
    ZodNull.create = (params) => {
        return new ZodNull({
            typeName: ZodFirstPartyTypeKind.ZodNull,
            ...processCreateParams(params),
        });
    };
    class ZodAny extends ZodType {
        constructor() {
            super(...arguments);
            // to prevent instances of other classes from extending ZodAny. this causes issues with catchall in ZodObject.
            this._any = true;
        }
        _parse(input) {
            return OK(input.data);
        }
    }
    ZodAny.create = (params) => {
        return new ZodAny({
            typeName: ZodFirstPartyTypeKind.ZodAny,
            ...processCreateParams(params),
        });
    };
    class ZodUnknown extends ZodType {
        constructor() {
            super(...arguments);
            // required
            this._unknown = true;
        }
        _parse(input) {
            return OK(input.data);
        }
    }
    ZodUnknown.create = (params) => {
        return new ZodUnknown({
            typeName: ZodFirstPartyTypeKind.ZodUnknown,
            ...processCreateParams(params),
        });
    };
    class ZodNever extends ZodType {
        _parse(input) {
            const ctx = this._getOrReturnCtx(input);
            addIssueToContext(ctx, {
                code: ZodIssueCode.invalid_type,
                expected: ZodParsedType.never,
                received: ctx.parsedType,
            });
            return INVALID;
        }
    }
    ZodNever.create = (params) => {
        return new ZodNever({
            typeName: ZodFirstPartyTypeKind.ZodNever,
            ...processCreateParams(params),
        });
    };
    class ZodVoid extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.undefined) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.void,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return OK(input.data);
        }
    }
    ZodVoid.create = (params) => {
        return new ZodVoid({
            typeName: ZodFirstPartyTypeKind.ZodVoid,
            ...processCreateParams(params),
        });
    };
    class ZodArray extends ZodType {
        _parse(input) {
            const { ctx, status } = this._processInputParams(input);
            const def = this._def;
            if (ctx.parsedType !== ZodParsedType.array) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.array,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            if (def.exactLength !== null) {
                const tooBig = ctx.data.length > def.exactLength.value;
                const tooSmall = ctx.data.length < def.exactLength.value;
                if (tooBig || tooSmall) {
                    addIssueToContext(ctx, {
                        code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
                        minimum: (tooSmall ? def.exactLength.value : undefined),
                        maximum: (tooBig ? def.exactLength.value : undefined),
                        type: "array",
                        inclusive: true,
                        exact: true,
                        message: def.exactLength.message,
                    });
                    status.dirty();
                }
            }
            if (def.minLength !== null) {
                if (ctx.data.length < def.minLength.value) {
                    addIssueToContext(ctx, {
                        code: ZodIssueCode.too_small,
                        minimum: def.minLength.value,
                        type: "array",
                        inclusive: true,
                        exact: false,
                        message: def.minLength.message,
                    });
                    status.dirty();
                }
            }
            if (def.maxLength !== null) {
                if (ctx.data.length > def.maxLength.value) {
                    addIssueToContext(ctx, {
                        code: ZodIssueCode.too_big,
                        maximum: def.maxLength.value,
                        type: "array",
                        inclusive: true,
                        exact: false,
                        message: def.maxLength.message,
                    });
                    status.dirty();
                }
            }
            if (ctx.common.async) {
                return Promise.all([...ctx.data].map((item, i) => {
                    return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
                })).then((result) => {
                    return ParseStatus.mergeArray(status, result);
                });
            }
            const result = [...ctx.data].map((item, i) => {
                return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
            });
            return ParseStatus.mergeArray(status, result);
        }
        get element() {
            return this._def.type;
        }
        min(minLength, message) {
            return new ZodArray({
                ...this._def,
                minLength: { value: minLength, message: errorUtil.toString(message) },
            });
        }
        max(maxLength, message) {
            return new ZodArray({
                ...this._def,
                maxLength: { value: maxLength, message: errorUtil.toString(message) },
            });
        }
        length(len, message) {
            return new ZodArray({
                ...this._def,
                exactLength: { value: len, message: errorUtil.toString(message) },
            });
        }
        nonempty(message) {
            return this.min(1, message);
        }
    }
    ZodArray.create = (schema, params) => {
        return new ZodArray({
            type: schema,
            minLength: null,
            maxLength: null,
            exactLength: null,
            typeName: ZodFirstPartyTypeKind.ZodArray,
            ...processCreateParams(params),
        });
    };
    function deepPartialify(schema) {
        if (schema instanceof ZodObject) {
            const newShape = {};
            for (const key in schema.shape) {
                const fieldSchema = schema.shape[key];
                newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
            }
            return new ZodObject({
                ...schema._def,
                shape: () => newShape,
            });
        }
        else if (schema instanceof ZodArray) {
            return new ZodArray({
                ...schema._def,
                type: deepPartialify(schema.element),
            });
        }
        else if (schema instanceof ZodOptional) {
            return ZodOptional.create(deepPartialify(schema.unwrap()));
        }
        else if (schema instanceof ZodNullable) {
            return ZodNullable.create(deepPartialify(schema.unwrap()));
        }
        else if (schema instanceof ZodTuple) {
            return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
        }
        else {
            return schema;
        }
    }
    class ZodObject extends ZodType {
        constructor() {
            super(...arguments);
            this._cached = null;
            /**
             * @deprecated In most cases, this is no longer needed - unknown properties are now silently stripped.
             * If you want to pass through unknown properties, use `.passthrough()` instead.
             */
            this.nonstrict = this.passthrough;
            // extend<
            //   Augmentation extends ZodRawShape,
            //   NewOutput extends util.flatten<{
            //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
            //       ? Augmentation[k]["_output"]
            //       : k extends keyof Output
            //       ? Output[k]
            //       : never;
            //   }>,
            //   NewInput extends util.flatten<{
            //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
            //       ? Augmentation[k]["_input"]
            //       : k extends keyof Input
            //       ? Input[k]
            //       : never;
            //   }>
            // >(
            //   augmentation: Augmentation
            // ): ZodObject<
            //   extendShape<T, Augmentation>,
            //   UnknownKeys,
            //   Catchall,
            //   NewOutput,
            //   NewInput
            // > {
            //   return new ZodObject({
            //     ...this._def,
            //     shape: () => ({
            //       ...this._def.shape(),
            //       ...augmentation,
            //     }),
            //   }) as any;
            // }
            /**
             * @deprecated Use `.extend` instead
             *  */
            this.augment = this.extend;
        }
        _getCached() {
            if (this._cached !== null)
                return this._cached;
            const shape = this._def.shape();
            const keys = util.objectKeys(shape);
            this._cached = { shape, keys };
            return this._cached;
        }
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.object) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.object,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const { status, ctx } = this._processInputParams(input);
            const { shape, keys: shapeKeys } = this._getCached();
            const extraKeys = [];
            if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
                for (const key in ctx.data) {
                    if (!shapeKeys.includes(key)) {
                        extraKeys.push(key);
                    }
                }
            }
            const pairs = [];
            for (const key of shapeKeys) {
                const keyValidator = shape[key];
                const value = ctx.data[key];
                pairs.push({
                    key: { status: "valid", value: key },
                    value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
                    alwaysSet: key in ctx.data,
                });
            }
            if (this._def.catchall instanceof ZodNever) {
                const unknownKeys = this._def.unknownKeys;
                if (unknownKeys === "passthrough") {
                    for (const key of extraKeys) {
                        pairs.push({
                            key: { status: "valid", value: key },
                            value: { status: "valid", value: ctx.data[key] },
                        });
                    }
                }
                else if (unknownKeys === "strict") {
                    if (extraKeys.length > 0) {
                        addIssueToContext(ctx, {
                            code: ZodIssueCode.unrecognized_keys,
                            keys: extraKeys,
                        });
                        status.dirty();
                    }
                }
                else if (unknownKeys === "strip") ;
                else {
                    throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
                }
            }
            else {
                // run catchall validation
                const catchall = this._def.catchall;
                for (const key of extraKeys) {
                    const value = ctx.data[key];
                    pairs.push({
                        key: { status: "valid", value: key },
                        value: catchall._parse(new ParseInputLazyPath(ctx, value, ctx.path, key) //, ctx.child(key), value, getParsedType(value)
                        ),
                        alwaysSet: key in ctx.data,
                    });
                }
            }
            if (ctx.common.async) {
                return Promise.resolve()
                    .then(async () => {
                    const syncPairs = [];
                    for (const pair of pairs) {
                        const key = await pair.key;
                        const value = await pair.value;
                        syncPairs.push({
                            key,
                            value,
                            alwaysSet: pair.alwaysSet,
                        });
                    }
                    return syncPairs;
                })
                    .then((syncPairs) => {
                    return ParseStatus.mergeObjectSync(status, syncPairs);
                });
            }
            else {
                return ParseStatus.mergeObjectSync(status, pairs);
            }
        }
        get shape() {
            return this._def.shape();
        }
        strict(message) {
            errorUtil.errToObj;
            return new ZodObject({
                ...this._def,
                unknownKeys: "strict",
                ...(message !== undefined
                    ? {
                        errorMap: (issue, ctx) => {
                            const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
                            if (issue.code === "unrecognized_keys")
                                return {
                                    message: errorUtil.errToObj(message).message ?? defaultError,
                                };
                            return {
                                message: defaultError,
                            };
                        },
                    }
                    : {}),
            });
        }
        strip() {
            return new ZodObject({
                ...this._def,
                unknownKeys: "strip",
            });
        }
        passthrough() {
            return new ZodObject({
                ...this._def,
                unknownKeys: "passthrough",
            });
        }
        // const AugmentFactory =
        //   <Def extends ZodObjectDef>(def: Def) =>
        //   <Augmentation extends ZodRawShape>(
        //     augmentation: Augmentation
        //   ): ZodObject<
        //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
        //     Def["unknownKeys"],
        //     Def["catchall"]
        //   > => {
        //     return new ZodObject({
        //       ...def,
        //       shape: () => ({
        //         ...def.shape(),
        //         ...augmentation,
        //       }),
        //     }) as any;
        //   };
        extend(augmentation) {
            return new ZodObject({
                ...this._def,
                shape: () => ({
                    ...this._def.shape(),
                    ...augmentation,
                }),
            });
        }
        /**
         * Prior to zod@1.0.12 there was a bug in the
         * inferred type of merged objects. Please
         * upgrade if you are experiencing issues.
         */
        merge(merging) {
            const merged = new ZodObject({
                unknownKeys: merging._def.unknownKeys,
                catchall: merging._def.catchall,
                shape: () => ({
                    ...this._def.shape(),
                    ...merging._def.shape(),
                }),
                typeName: ZodFirstPartyTypeKind.ZodObject,
            });
            return merged;
        }
        // merge<
        //   Incoming extends AnyZodObject,
        //   Augmentation extends Incoming["shape"],
        //   NewOutput extends {
        //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
        //       ? Augmentation[k]["_output"]
        //       : k extends keyof Output
        //       ? Output[k]
        //       : never;
        //   },
        //   NewInput extends {
        //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
        //       ? Augmentation[k]["_input"]
        //       : k extends keyof Input
        //       ? Input[k]
        //       : never;
        //   }
        // >(
        //   merging: Incoming
        // ): ZodObject<
        //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
        //   Incoming["_def"]["unknownKeys"],
        //   Incoming["_def"]["catchall"],
        //   NewOutput,
        //   NewInput
        // > {
        //   const merged: any = new ZodObject({
        //     unknownKeys: merging._def.unknownKeys,
        //     catchall: merging._def.catchall,
        //     shape: () =>
        //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
        //     typeName: ZodFirstPartyTypeKind.ZodObject,
        //   }) as any;
        //   return merged;
        // }
        setKey(key, schema) {
            return this.augment({ [key]: schema });
        }
        // merge<Incoming extends AnyZodObject>(
        //   merging: Incoming
        // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
        // ZodObject<
        //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
        //   Incoming["_def"]["unknownKeys"],
        //   Incoming["_def"]["catchall"]
        // > {
        //   // const mergedShape = objectUtil.mergeShapes(
        //   //   this._def.shape(),
        //   //   merging._def.shape()
        //   // );
        //   const merged: any = new ZodObject({
        //     unknownKeys: merging._def.unknownKeys,
        //     catchall: merging._def.catchall,
        //     shape: () =>
        //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
        //     typeName: ZodFirstPartyTypeKind.ZodObject,
        //   }) as any;
        //   return merged;
        // }
        catchall(index) {
            return new ZodObject({
                ...this._def,
                catchall: index,
            });
        }
        pick(mask) {
            const shape = {};
            for (const key of util.objectKeys(mask)) {
                if (mask[key] && this.shape[key]) {
                    shape[key] = this.shape[key];
                }
            }
            return new ZodObject({
                ...this._def,
                shape: () => shape,
            });
        }
        omit(mask) {
            const shape = {};
            for (const key of util.objectKeys(this.shape)) {
                if (!mask[key]) {
                    shape[key] = this.shape[key];
                }
            }
            return new ZodObject({
                ...this._def,
                shape: () => shape,
            });
        }
        /**
         * @deprecated
         */
        deepPartial() {
            return deepPartialify(this);
        }
        partial(mask) {
            const newShape = {};
            for (const key of util.objectKeys(this.shape)) {
                const fieldSchema = this.shape[key];
                if (mask && !mask[key]) {
                    newShape[key] = fieldSchema;
                }
                else {
                    newShape[key] = fieldSchema.optional();
                }
            }
            return new ZodObject({
                ...this._def,
                shape: () => newShape,
            });
        }
        required(mask) {
            const newShape = {};
            for (const key of util.objectKeys(this.shape)) {
                if (mask && !mask[key]) {
                    newShape[key] = this.shape[key];
                }
                else {
                    const fieldSchema = this.shape[key];
                    let newField = fieldSchema;
                    while (newField instanceof ZodOptional) {
                        newField = newField._def.innerType;
                    }
                    newShape[key] = newField;
                }
            }
            return new ZodObject({
                ...this._def,
                shape: () => newShape,
            });
        }
        keyof() {
            return createZodEnum(util.objectKeys(this.shape));
        }
    }
    ZodObject.create = (shape, params) => {
        return new ZodObject({
            shape: () => shape,
            unknownKeys: "strip",
            catchall: ZodNever.create(),
            typeName: ZodFirstPartyTypeKind.ZodObject,
            ...processCreateParams(params),
        });
    };
    ZodObject.strictCreate = (shape, params) => {
        return new ZodObject({
            shape: () => shape,
            unknownKeys: "strict",
            catchall: ZodNever.create(),
            typeName: ZodFirstPartyTypeKind.ZodObject,
            ...processCreateParams(params),
        });
    };
    ZodObject.lazycreate = (shape, params) => {
        return new ZodObject({
            shape,
            unknownKeys: "strip",
            catchall: ZodNever.create(),
            typeName: ZodFirstPartyTypeKind.ZodObject,
            ...processCreateParams(params),
        });
    };
    class ZodUnion extends ZodType {
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            const options = this._def.options;
            function handleResults(results) {
                // return first issue-free validation if it exists
                for (const result of results) {
                    if (result.result.status === "valid") {
                        return result.result;
                    }
                }
                for (const result of results) {
                    if (result.result.status === "dirty") {
                        // add issues from dirty option
                        ctx.common.issues.push(...result.ctx.common.issues);
                        return result.result;
                    }
                }
                // return invalid
                const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_union,
                    unionErrors,
                });
                return INVALID;
            }
            if (ctx.common.async) {
                return Promise.all(options.map(async (option) => {
                    const childCtx = {
                        ...ctx,
                        common: {
                            ...ctx.common,
                            issues: [],
                        },
                        parent: null,
                    };
                    return {
                        result: await option._parseAsync({
                            data: ctx.data,
                            path: ctx.path,
                            parent: childCtx,
                        }),
                        ctx: childCtx,
                    };
                })).then(handleResults);
            }
            else {
                let dirty = undefined;
                const issues = [];
                for (const option of options) {
                    const childCtx = {
                        ...ctx,
                        common: {
                            ...ctx.common,
                            issues: [],
                        },
                        parent: null,
                    };
                    const result = option._parseSync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: childCtx,
                    });
                    if (result.status === "valid") {
                        return result;
                    }
                    else if (result.status === "dirty" && !dirty) {
                        dirty = { result, ctx: childCtx };
                    }
                    if (childCtx.common.issues.length) {
                        issues.push(childCtx.common.issues);
                    }
                }
                if (dirty) {
                    ctx.common.issues.push(...dirty.ctx.common.issues);
                    return dirty.result;
                }
                const unionErrors = issues.map((issues) => new ZodError(issues));
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_union,
                    unionErrors,
                });
                return INVALID;
            }
        }
        get options() {
            return this._def.options;
        }
    }
    ZodUnion.create = (types, params) => {
        return new ZodUnion({
            options: types,
            typeName: ZodFirstPartyTypeKind.ZodUnion,
            ...processCreateParams(params),
        });
    };
    /////////////////////////////////////////////////////
    /////////////////////////////////////////////////////
    //////////                                 //////////
    //////////      ZodDiscriminatedUnion      //////////
    //////////                                 //////////
    /////////////////////////////////////////////////////
    /////////////////////////////////////////////////////
    const getDiscriminator = (type) => {
        if (type instanceof ZodLazy) {
            return getDiscriminator(type.schema);
        }
        else if (type instanceof ZodEffects) {
            return getDiscriminator(type.innerType());
        }
        else if (type instanceof ZodLiteral) {
            return [type.value];
        }
        else if (type instanceof ZodEnum) {
            return type.options;
        }
        else if (type instanceof ZodNativeEnum) {
            // eslint-disable-next-line ban/ban
            return util.objectValues(type.enum);
        }
        else if (type instanceof ZodDefault) {
            return getDiscriminator(type._def.innerType);
        }
        else if (type instanceof ZodUndefined) {
            return [undefined];
        }
        else if (type instanceof ZodNull) {
            return [null];
        }
        else if (type instanceof ZodOptional) {
            return [undefined, ...getDiscriminator(type.unwrap())];
        }
        else if (type instanceof ZodNullable) {
            return [null, ...getDiscriminator(type.unwrap())];
        }
        else if (type instanceof ZodBranded) {
            return getDiscriminator(type.unwrap());
        }
        else if (type instanceof ZodReadonly) {
            return getDiscriminator(type.unwrap());
        }
        else if (type instanceof ZodCatch) {
            return getDiscriminator(type._def.innerType);
        }
        else {
            return [];
        }
    };
    class ZodDiscriminatedUnion extends ZodType {
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.object) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.object,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const discriminator = this.discriminator;
            const discriminatorValue = ctx.data[discriminator];
            const option = this.optionsMap.get(discriminatorValue);
            if (!option) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_union_discriminator,
                    options: Array.from(this.optionsMap.keys()),
                    path: [discriminator],
                });
                return INVALID;
            }
            if (ctx.common.async) {
                return option._parseAsync({
                    data: ctx.data,
                    path: ctx.path,
                    parent: ctx,
                });
            }
            else {
                return option._parseSync({
                    data: ctx.data,
                    path: ctx.path,
                    parent: ctx,
                });
            }
        }
        get discriminator() {
            return this._def.discriminator;
        }
        get options() {
            return this._def.options;
        }
        get optionsMap() {
            return this._def.optionsMap;
        }
        /**
         * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
         * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
         * have a different value for each object in the union.
         * @param discriminator the name of the discriminator property
         * @param types an array of object schemas
         * @param params
         */
        static create(discriminator, options, params) {
            // Get all the valid discriminator values
            const optionsMap = new Map();
            // try {
            for (const type of options) {
                const discriminatorValues = getDiscriminator(type.shape[discriminator]);
                if (!discriminatorValues.length) {
                    throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
                }
                for (const value of discriminatorValues) {
                    if (optionsMap.has(value)) {
                        throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
                    }
                    optionsMap.set(value, type);
                }
            }
            return new ZodDiscriminatedUnion({
                typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
                discriminator,
                options,
                optionsMap,
                ...processCreateParams(params),
            });
        }
    }
    function mergeValues(a, b) {
        const aType = getParsedType(a);
        const bType = getParsedType(b);
        if (a === b) {
            return { valid: true, data: a };
        }
        else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
            const bKeys = util.objectKeys(b);
            const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
            const newObj = { ...a, ...b };
            for (const key of sharedKeys) {
                const sharedValue = mergeValues(a[key], b[key]);
                if (!sharedValue.valid) {
                    return { valid: false };
                }
                newObj[key] = sharedValue.data;
            }
            return { valid: true, data: newObj };
        }
        else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
            if (a.length !== b.length) {
                return { valid: false };
            }
            const newArray = [];
            for (let index = 0; index < a.length; index++) {
                const itemA = a[index];
                const itemB = b[index];
                const sharedValue = mergeValues(itemA, itemB);
                if (!sharedValue.valid) {
                    return { valid: false };
                }
                newArray.push(sharedValue.data);
            }
            return { valid: true, data: newArray };
        }
        else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
            return { valid: true, data: a };
        }
        else {
            return { valid: false };
        }
    }
    class ZodIntersection extends ZodType {
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            const handleParsed = (parsedLeft, parsedRight) => {
                if (isAborted(parsedLeft) || isAborted(parsedRight)) {
                    return INVALID;
                }
                const merged = mergeValues(parsedLeft.value, parsedRight.value);
                if (!merged.valid) {
                    addIssueToContext(ctx, {
                        code: ZodIssueCode.invalid_intersection_types,
                    });
                    return INVALID;
                }
                if (isDirty(parsedLeft) || isDirty(parsedRight)) {
                    status.dirty();
                }
                return { status: status.value, value: merged.data };
            };
            if (ctx.common.async) {
                return Promise.all([
                    this._def.left._parseAsync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: ctx,
                    }),
                    this._def.right._parseAsync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: ctx,
                    }),
                ]).then(([left, right]) => handleParsed(left, right));
            }
            else {
                return handleParsed(this._def.left._parseSync({
                    data: ctx.data,
                    path: ctx.path,
                    parent: ctx,
                }), this._def.right._parseSync({
                    data: ctx.data,
                    path: ctx.path,
                    parent: ctx,
                }));
            }
        }
    }
    ZodIntersection.create = (left, right, params) => {
        return new ZodIntersection({
            left: left,
            right: right,
            typeName: ZodFirstPartyTypeKind.ZodIntersection,
            ...processCreateParams(params),
        });
    };
    // type ZodTupleItems = [ZodTypeAny, ...ZodTypeAny[]];
    class ZodTuple extends ZodType {
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.array) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.array,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            if (ctx.data.length < this._def.items.length) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.too_small,
                    minimum: this._def.items.length,
                    inclusive: true,
                    exact: false,
                    type: "array",
                });
                return INVALID;
            }
            const rest = this._def.rest;
            if (!rest && ctx.data.length > this._def.items.length) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.too_big,
                    maximum: this._def.items.length,
                    inclusive: true,
                    exact: false,
                    type: "array",
                });
                status.dirty();
            }
            const items = [...ctx.data]
                .map((item, itemIndex) => {
                const schema = this._def.items[itemIndex] || this._def.rest;
                if (!schema)
                    return null;
                return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
            })
                .filter((x) => !!x); // filter nulls
            if (ctx.common.async) {
                return Promise.all(items).then((results) => {
                    return ParseStatus.mergeArray(status, results);
                });
            }
            else {
                return ParseStatus.mergeArray(status, items);
            }
        }
        get items() {
            return this._def.items;
        }
        rest(rest) {
            return new ZodTuple({
                ...this._def,
                rest,
            });
        }
    }
    ZodTuple.create = (schemas, params) => {
        if (!Array.isArray(schemas)) {
            throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
        }
        return new ZodTuple({
            items: schemas,
            typeName: ZodFirstPartyTypeKind.ZodTuple,
            rest: null,
            ...processCreateParams(params),
        });
    };
    class ZodRecord extends ZodType {
        get keySchema() {
            return this._def.keyType;
        }
        get valueSchema() {
            return this._def.valueType;
        }
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.object) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.object,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const pairs = [];
            const keyType = this._def.keyType;
            const valueType = this._def.valueType;
            for (const key in ctx.data) {
                pairs.push({
                    key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
                    value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
                    alwaysSet: key in ctx.data,
                });
            }
            if (ctx.common.async) {
                return ParseStatus.mergeObjectAsync(status, pairs);
            }
            else {
                return ParseStatus.mergeObjectSync(status, pairs);
            }
        }
        get element() {
            return this._def.valueType;
        }
        static create(first, second, third) {
            if (second instanceof ZodType) {
                return new ZodRecord({
                    keyType: first,
                    valueType: second,
                    typeName: ZodFirstPartyTypeKind.ZodRecord,
                    ...processCreateParams(third),
                });
            }
            return new ZodRecord({
                keyType: ZodString.create(),
                valueType: first,
                typeName: ZodFirstPartyTypeKind.ZodRecord,
                ...processCreateParams(second),
            });
        }
    }
    class ZodMap extends ZodType {
        get keySchema() {
            return this._def.keyType;
        }
        get valueSchema() {
            return this._def.valueType;
        }
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.map) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.map,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const keyType = this._def.keyType;
            const valueType = this._def.valueType;
            const pairs = [...ctx.data.entries()].map(([key, value], index) => {
                return {
                    key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
                    value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"])),
                };
            });
            if (ctx.common.async) {
                const finalMap = new Map();
                return Promise.resolve().then(async () => {
                    for (const pair of pairs) {
                        const key = await pair.key;
                        const value = await pair.value;
                        if (key.status === "aborted" || value.status === "aborted") {
                            return INVALID;
                        }
                        if (key.status === "dirty" || value.status === "dirty") {
                            status.dirty();
                        }
                        finalMap.set(key.value, value.value);
                    }
                    return { status: status.value, value: finalMap };
                });
            }
            else {
                const finalMap = new Map();
                for (const pair of pairs) {
                    const key = pair.key;
                    const value = pair.value;
                    if (key.status === "aborted" || value.status === "aborted") {
                        return INVALID;
                    }
                    if (key.status === "dirty" || value.status === "dirty") {
                        status.dirty();
                    }
                    finalMap.set(key.value, value.value);
                }
                return { status: status.value, value: finalMap };
            }
        }
    }
    ZodMap.create = (keyType, valueType, params) => {
        return new ZodMap({
            valueType,
            keyType,
            typeName: ZodFirstPartyTypeKind.ZodMap,
            ...processCreateParams(params),
        });
    };
    class ZodSet extends ZodType {
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.set) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.set,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const def = this._def;
            if (def.minSize !== null) {
                if (ctx.data.size < def.minSize.value) {
                    addIssueToContext(ctx, {
                        code: ZodIssueCode.too_small,
                        minimum: def.minSize.value,
                        type: "set",
                        inclusive: true,
                        exact: false,
                        message: def.minSize.message,
                    });
                    status.dirty();
                }
            }
            if (def.maxSize !== null) {
                if (ctx.data.size > def.maxSize.value) {
                    addIssueToContext(ctx, {
                        code: ZodIssueCode.too_big,
                        maximum: def.maxSize.value,
                        type: "set",
                        inclusive: true,
                        exact: false,
                        message: def.maxSize.message,
                    });
                    status.dirty();
                }
            }
            const valueType = this._def.valueType;
            function finalizeSet(elements) {
                const parsedSet = new Set();
                for (const element of elements) {
                    if (element.status === "aborted")
                        return INVALID;
                    if (element.status === "dirty")
                        status.dirty();
                    parsedSet.add(element.value);
                }
                return { status: status.value, value: parsedSet };
            }
            const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
            if (ctx.common.async) {
                return Promise.all(elements).then((elements) => finalizeSet(elements));
            }
            else {
                return finalizeSet(elements);
            }
        }
        min(minSize, message) {
            return new ZodSet({
                ...this._def,
                minSize: { value: minSize, message: errorUtil.toString(message) },
            });
        }
        max(maxSize, message) {
            return new ZodSet({
                ...this._def,
                maxSize: { value: maxSize, message: errorUtil.toString(message) },
            });
        }
        size(size, message) {
            return this.min(size, message).max(size, message);
        }
        nonempty(message) {
            return this.min(1, message);
        }
    }
    ZodSet.create = (valueType, params) => {
        return new ZodSet({
            valueType,
            minSize: null,
            maxSize: null,
            typeName: ZodFirstPartyTypeKind.ZodSet,
            ...processCreateParams(params),
        });
    };
    class ZodLazy extends ZodType {
        get schema() {
            return this._def.getter();
        }
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            const lazySchema = this._def.getter();
            return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
        }
    }
    ZodLazy.create = (getter, params) => {
        return new ZodLazy({
            getter: getter,
            typeName: ZodFirstPartyTypeKind.ZodLazy,
            ...processCreateParams(params),
        });
    };
    class ZodLiteral extends ZodType {
        _parse(input) {
            if (input.data !== this._def.value) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    received: ctx.data,
                    code: ZodIssueCode.invalid_literal,
                    expected: this._def.value,
                });
                return INVALID;
            }
            return { status: "valid", value: input.data };
        }
        get value() {
            return this._def.value;
        }
    }
    ZodLiteral.create = (value, params) => {
        return new ZodLiteral({
            value: value,
            typeName: ZodFirstPartyTypeKind.ZodLiteral,
            ...processCreateParams(params),
        });
    };
    function createZodEnum(values, params) {
        return new ZodEnum({
            values,
            typeName: ZodFirstPartyTypeKind.ZodEnum,
            ...processCreateParams(params),
        });
    }
    class ZodEnum extends ZodType {
        _parse(input) {
            if (typeof input.data !== "string") {
                const ctx = this._getOrReturnCtx(input);
                const expectedValues = this._def.values;
                addIssueToContext(ctx, {
                    expected: util.joinValues(expectedValues),
                    received: ctx.parsedType,
                    code: ZodIssueCode.invalid_type,
                });
                return INVALID;
            }
            if (!this._cache) {
                this._cache = new Set(this._def.values);
            }
            if (!this._cache.has(input.data)) {
                const ctx = this._getOrReturnCtx(input);
                const expectedValues = this._def.values;
                addIssueToContext(ctx, {
                    received: ctx.data,
                    code: ZodIssueCode.invalid_enum_value,
                    options: expectedValues,
                });
                return INVALID;
            }
            return OK(input.data);
        }
        get options() {
            return this._def.values;
        }
        get enum() {
            const enumValues = {};
            for (const val of this._def.values) {
                enumValues[val] = val;
            }
            return enumValues;
        }
        get Values() {
            const enumValues = {};
            for (const val of this._def.values) {
                enumValues[val] = val;
            }
            return enumValues;
        }
        get Enum() {
            const enumValues = {};
            for (const val of this._def.values) {
                enumValues[val] = val;
            }
            return enumValues;
        }
        extract(values, newDef = this._def) {
            return ZodEnum.create(values, {
                ...this._def,
                ...newDef,
            });
        }
        exclude(values, newDef = this._def) {
            return ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
                ...this._def,
                ...newDef,
            });
        }
    }
    ZodEnum.create = createZodEnum;
    class ZodNativeEnum extends ZodType {
        _parse(input) {
            const nativeEnumValues = util.getValidEnumValues(this._def.values);
            const ctx = this._getOrReturnCtx(input);
            if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
                const expectedValues = util.objectValues(nativeEnumValues);
                addIssueToContext(ctx, {
                    expected: util.joinValues(expectedValues),
                    received: ctx.parsedType,
                    code: ZodIssueCode.invalid_type,
                });
                return INVALID;
            }
            if (!this._cache) {
                this._cache = new Set(util.getValidEnumValues(this._def.values));
            }
            if (!this._cache.has(input.data)) {
                const expectedValues = util.objectValues(nativeEnumValues);
                addIssueToContext(ctx, {
                    received: ctx.data,
                    code: ZodIssueCode.invalid_enum_value,
                    options: expectedValues,
                });
                return INVALID;
            }
            return OK(input.data);
        }
        get enum() {
            return this._def.values;
        }
    }
    ZodNativeEnum.create = (values, params) => {
        return new ZodNativeEnum({
            values: values,
            typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
            ...processCreateParams(params),
        });
    };
    class ZodPromise extends ZodType {
        unwrap() {
            return this._def.type;
        }
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.promise,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
            return OK(promisified.then((data) => {
                return this._def.type.parseAsync(data, {
                    path: ctx.path,
                    errorMap: ctx.common.contextualErrorMap,
                });
            }));
        }
    }
    ZodPromise.create = (schema, params) => {
        return new ZodPromise({
            type: schema,
            typeName: ZodFirstPartyTypeKind.ZodPromise,
            ...processCreateParams(params),
        });
    };
    class ZodEffects extends ZodType {
        innerType() {
            return this._def.schema;
        }
        sourceType() {
            return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects
                ? this._def.schema.sourceType()
                : this._def.schema;
        }
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            const effect = this._def.effect || null;
            const checkCtx = {
                addIssue: (arg) => {
                    addIssueToContext(ctx, arg);
                    if (arg.fatal) {
                        status.abort();
                    }
                    else {
                        status.dirty();
                    }
                },
                get path() {
                    return ctx.path;
                },
            };
            checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
            if (effect.type === "preprocess") {
                const processed = effect.transform(ctx.data, checkCtx);
                if (ctx.common.async) {
                    return Promise.resolve(processed).then(async (processed) => {
                        if (status.value === "aborted")
                            return INVALID;
                        const result = await this._def.schema._parseAsync({
                            data: processed,
                            path: ctx.path,
                            parent: ctx,
                        });
                        if (result.status === "aborted")
                            return INVALID;
                        if (result.status === "dirty")
                            return DIRTY(result.value);
                        if (status.value === "dirty")
                            return DIRTY(result.value);
                        return result;
                    });
                }
                else {
                    if (status.value === "aborted")
                        return INVALID;
                    const result = this._def.schema._parseSync({
                        data: processed,
                        path: ctx.path,
                        parent: ctx,
                    });
                    if (result.status === "aborted")
                        return INVALID;
                    if (result.status === "dirty")
                        return DIRTY(result.value);
                    if (status.value === "dirty")
                        return DIRTY(result.value);
                    return result;
                }
            }
            if (effect.type === "refinement") {
                const executeRefinement = (acc) => {
                    const result = effect.refinement(acc, checkCtx);
                    if (ctx.common.async) {
                        return Promise.resolve(result);
                    }
                    if (result instanceof Promise) {
                        throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
                    }
                    return acc;
                };
                if (ctx.common.async === false) {
                    const inner = this._def.schema._parseSync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: ctx,
                    });
                    if (inner.status === "aborted")
                        return INVALID;
                    if (inner.status === "dirty")
                        status.dirty();
                    // return value is ignored
                    executeRefinement(inner.value);
                    return { status: status.value, value: inner.value };
                }
                else {
                    return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
                        if (inner.status === "aborted")
                            return INVALID;
                        if (inner.status === "dirty")
                            status.dirty();
                        return executeRefinement(inner.value).then(() => {
                            return { status: status.value, value: inner.value };
                        });
                    });
                }
            }
            if (effect.type === "transform") {
                if (ctx.common.async === false) {
                    const base = this._def.schema._parseSync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: ctx,
                    });
                    if (!isValid(base))
                        return INVALID;
                    const result = effect.transform(base.value, checkCtx);
                    if (result instanceof Promise) {
                        throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
                    }
                    return { status: status.value, value: result };
                }
                else {
                    return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
                        if (!isValid(base))
                            return INVALID;
                        return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
                            status: status.value,
                            value: result,
                        }));
                    });
                }
            }
            util.assertNever(effect);
        }
    }
    ZodEffects.create = (schema, effect, params) => {
        return new ZodEffects({
            schema,
            typeName: ZodFirstPartyTypeKind.ZodEffects,
            effect,
            ...processCreateParams(params),
        });
    };
    ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
        return new ZodEffects({
            schema,
            effect: { type: "preprocess", transform: preprocess },
            typeName: ZodFirstPartyTypeKind.ZodEffects,
            ...processCreateParams(params),
        });
    };
    class ZodOptional extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType === ZodParsedType.undefined) {
                return OK(undefined);
            }
            return this._def.innerType._parse(input);
        }
        unwrap() {
            return this._def.innerType;
        }
    }
    ZodOptional.create = (type, params) => {
        return new ZodOptional({
            innerType: type,
            typeName: ZodFirstPartyTypeKind.ZodOptional,
            ...processCreateParams(params),
        });
    };
    class ZodNullable extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType === ZodParsedType.null) {
                return OK(null);
            }
            return this._def.innerType._parse(input);
        }
        unwrap() {
            return this._def.innerType;
        }
    }
    ZodNullable.create = (type, params) => {
        return new ZodNullable({
            innerType: type,
            typeName: ZodFirstPartyTypeKind.ZodNullable,
            ...processCreateParams(params),
        });
    };
    class ZodDefault extends ZodType {
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            let data = ctx.data;
            if (ctx.parsedType === ZodParsedType.undefined) {
                data = this._def.defaultValue();
            }
            return this._def.innerType._parse({
                data,
                path: ctx.path,
                parent: ctx,
            });
        }
        removeDefault() {
            return this._def.innerType;
        }
    }
    ZodDefault.create = (type, params) => {
        return new ZodDefault({
            innerType: type,
            typeName: ZodFirstPartyTypeKind.ZodDefault,
            defaultValue: typeof params.default === "function" ? params.default : () => params.default,
            ...processCreateParams(params),
        });
    };
    class ZodCatch extends ZodType {
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            // newCtx is used to not collect issues from inner types in ctx
            const newCtx = {
                ...ctx,
                common: {
                    ...ctx.common,
                    issues: [],
                },
            };
            const result = this._def.innerType._parse({
                data: newCtx.data,
                path: newCtx.path,
                parent: {
                    ...newCtx,
                },
            });
            if (isAsync(result)) {
                return result.then((result) => {
                    return {
                        status: "valid",
                        value: result.status === "valid"
                            ? result.value
                            : this._def.catchValue({
                                get error() {
                                    return new ZodError(newCtx.common.issues);
                                },
                                input: newCtx.data,
                            }),
                    };
                });
            }
            else {
                return {
                    status: "valid",
                    value: result.status === "valid"
                        ? result.value
                        : this._def.catchValue({
                            get error() {
                                return new ZodError(newCtx.common.issues);
                            },
                            input: newCtx.data,
                        }),
                };
            }
        }
        removeCatch() {
            return this._def.innerType;
        }
    }
    ZodCatch.create = (type, params) => {
        return new ZodCatch({
            innerType: type,
            typeName: ZodFirstPartyTypeKind.ZodCatch,
            catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
            ...processCreateParams(params),
        });
    };
    class ZodNaN extends ZodType {
        _parse(input) {
            const parsedType = this._getType(input);
            if (parsedType !== ZodParsedType.nan) {
                const ctx = this._getOrReturnCtx(input);
                addIssueToContext(ctx, {
                    code: ZodIssueCode.invalid_type,
                    expected: ZodParsedType.nan,
                    received: ctx.parsedType,
                });
                return INVALID;
            }
            return { status: "valid", value: input.data };
        }
    }
    ZodNaN.create = (params) => {
        return new ZodNaN({
            typeName: ZodFirstPartyTypeKind.ZodNaN,
            ...processCreateParams(params),
        });
    };
    class ZodBranded extends ZodType {
        _parse(input) {
            const { ctx } = this._processInputParams(input);
            const data = ctx.data;
            return this._def.type._parse({
                data,
                path: ctx.path,
                parent: ctx,
            });
        }
        unwrap() {
            return this._def.type;
        }
    }
    class ZodPipeline extends ZodType {
        _parse(input) {
            const { status, ctx } = this._processInputParams(input);
            if (ctx.common.async) {
                const handleAsync = async () => {
                    const inResult = await this._def.in._parseAsync({
                        data: ctx.data,
                        path: ctx.path,
                        parent: ctx,
                    });
                    if (inResult.status === "aborted")
                        return INVALID;
                    if (inResult.status === "dirty") {
                        status.dirty();
                        return DIRTY(inResult.value);
                    }
                    else {
                        return this._def.out._parseAsync({
                            data: inResult.value,
                            path: ctx.path,
                            parent: ctx,
                        });
                    }
                };
                return handleAsync();
            }
            else {
                const inResult = this._def.in._parseSync({
                    data: ctx.data,
                    path: ctx.path,
                    parent: ctx,
                });
                if (inResult.status === "aborted")
                    return INVALID;
                if (inResult.status === "dirty") {
                    status.dirty();
                    return {
                        status: "dirty",
                        value: inResult.value,
                    };
                }
                else {
                    return this._def.out._parseSync({
                        data: inResult.value,
                        path: ctx.path,
                        parent: ctx,
                    });
                }
            }
        }
        static create(a, b) {
            return new ZodPipeline({
                in: a,
                out: b,
                typeName: ZodFirstPartyTypeKind.ZodPipeline,
            });
        }
    }
    class ZodReadonly extends ZodType {
        _parse(input) {
            const result = this._def.innerType._parse(input);
            const freeze = (data) => {
                if (isValid(data)) {
                    data.value = Object.freeze(data.value);
                }
                return data;
            };
            return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
        }
        unwrap() {
            return this._def.innerType;
        }
    }
    ZodReadonly.create = (type, params) => {
        return new ZodReadonly({
            innerType: type,
            typeName: ZodFirstPartyTypeKind.ZodReadonly,
            ...processCreateParams(params),
        });
    };
    var ZodFirstPartyTypeKind;
    (function (ZodFirstPartyTypeKind) {
        ZodFirstPartyTypeKind["ZodString"] = "ZodString";
        ZodFirstPartyTypeKind["ZodNumber"] = "ZodNumber";
        ZodFirstPartyTypeKind["ZodNaN"] = "ZodNaN";
        ZodFirstPartyTypeKind["ZodBigInt"] = "ZodBigInt";
        ZodFirstPartyTypeKind["ZodBoolean"] = "ZodBoolean";
        ZodFirstPartyTypeKind["ZodDate"] = "ZodDate";
        ZodFirstPartyTypeKind["ZodSymbol"] = "ZodSymbol";
        ZodFirstPartyTypeKind["ZodUndefined"] = "ZodUndefined";
        ZodFirstPartyTypeKind["ZodNull"] = "ZodNull";
        ZodFirstPartyTypeKind["ZodAny"] = "ZodAny";
        ZodFirstPartyTypeKind["ZodUnknown"] = "ZodUnknown";
        ZodFirstPartyTypeKind["ZodNever"] = "ZodNever";
        ZodFirstPartyTypeKind["ZodVoid"] = "ZodVoid";
        ZodFirstPartyTypeKind["ZodArray"] = "ZodArray";
        ZodFirstPartyTypeKind["ZodObject"] = "ZodObject";
        ZodFirstPartyTypeKind["ZodUnion"] = "ZodUnion";
        ZodFirstPartyTypeKind["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
        ZodFirstPartyTypeKind["ZodIntersection"] = "ZodIntersection";
        ZodFirstPartyTypeKind["ZodTuple"] = "ZodTuple";
        ZodFirstPartyTypeKind["ZodRecord"] = "ZodRecord";
        ZodFirstPartyTypeKind["ZodMap"] = "ZodMap";
        ZodFirstPartyTypeKind["ZodSet"] = "ZodSet";
        ZodFirstPartyTypeKind["ZodFunction"] = "ZodFunction";
        ZodFirstPartyTypeKind["ZodLazy"] = "ZodLazy";
        ZodFirstPartyTypeKind["ZodLiteral"] = "ZodLiteral";
        ZodFirstPartyTypeKind["ZodEnum"] = "ZodEnum";
        ZodFirstPartyTypeKind["ZodEffects"] = "ZodEffects";
        ZodFirstPartyTypeKind["ZodNativeEnum"] = "ZodNativeEnum";
        ZodFirstPartyTypeKind["ZodOptional"] = "ZodOptional";
        ZodFirstPartyTypeKind["ZodNullable"] = "ZodNullable";
        ZodFirstPartyTypeKind["ZodDefault"] = "ZodDefault";
        ZodFirstPartyTypeKind["ZodCatch"] = "ZodCatch";
        ZodFirstPartyTypeKind["ZodPromise"] = "ZodPromise";
        ZodFirstPartyTypeKind["ZodBranded"] = "ZodBranded";
        ZodFirstPartyTypeKind["ZodPipeline"] = "ZodPipeline";
        ZodFirstPartyTypeKind["ZodReadonly"] = "ZodReadonly";
    })(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
    const stringType = ZodString.create;
    const numberType = ZodNumber.create;
    ZodBigInt.create;
    const booleanType = ZodBoolean.create;
    const dateType = ZodDate.create;
    const nullType = ZodNull.create;
    const unknownType = ZodUnknown.create;
    ZodNever.create;
    const arrayType = ZodArray.create;
    const objectType = ZodObject.create;
    const unionType = ZodUnion.create;
    const discriminatedUnionType = ZodDiscriminatedUnion.create;
    ZodIntersection.create;
    ZodTuple.create;
    const recordType = ZodRecord.create;
    const literalType = ZodLiteral.create;
    const enumType = ZodEnum.create;
    ZodPromise.create;
    ZodOptional.create;
    ZodNullable.create;
    const preprocessType = ZodEffects.createWithPreprocess;
    const coerce = {
        string: ((arg) => ZodString.create({ ...arg, coerce: true })),
        number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
        boolean: ((arg) => ZodBoolean.create({
            ...arg,
            coerce: true,
        })),
        bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
        date: ((arg) => ZodDate.create({ ...arg, coerce: true })),
    };

    var ColumnType;
    (function (ColumnType) {
        ColumnType["STRING"] = "string";
        ColumnType["DATE"] = "date";
        ColumnType["DATETIME"] = "datetime";
        ColumnType["INTEGER"] = "integer";
        ColumnType["FLOAT"] = "float";
        ColumnType["BOOLEAN"] = "boolean";
        ColumnType["UUID"] = "uuid";
        ColumnType["JSON"] = "json";
    })(ColumnType || (ColumnType = {}));
    // Postgres supports the same referential actions for ON UPDATE as ON DELETE;
    // introspection can return SET NULL / SET DEFAULT, so the schema must accept them.
    const onUpdateActionSchema = enumType([
        'CASCADE',
        'SET NULL',
        'SET DEFAULT',
        'RESTRICT',
        'NO ACTION',
    ]);
    const onDeleteActionSchema = enumType([
        'CASCADE',
        'SET NULL',
        'SET DEFAULT',
        'RESTRICT',
        'NO ACTION',
    ]);
    const columnTypeSchema = enumType([
        ColumnType.STRING,
        ColumnType.DATE,
        ColumnType.DATETIME,
        ColumnType.INTEGER,
        ColumnType.FLOAT,
        ColumnType.BOOLEAN,
        ColumnType.UUID,
        ColumnType.JSON,
    ]);
    const foreignKeyReferenceSchema = objectType({
        sourceColumn: stringType().min(1, 'Source column cannot be empty'),
        referenceColumn: stringType().min(1, 'Reference column cannot be empty'),
    });
    // A foreign key is a table-level constraint: one entity per constraint, with an
    // ordered list of (source -> reference) column pairs. Composite keys are a single
    // entity with multiple pairs, never duplicated across columns.
    const foreignKeySchema = objectType({
        // Constraint identity. Populated when reading schema; derived by the backend on create.
        constraintName: stringType().optional(),
        referenceTable: stringType().min(1, 'Target table cannot be empty'),
        referenceColumns: arrayType(foreignKeyReferenceSchema)
            .min(1, 'At least one column mapping is required'),
        onDelete: onDeleteActionSchema,
        onUpdate: onUpdateActionSchema,
    });
    const columnSchema = objectType({
        columnName: stringType()
            .min(1, 'Column name cannot be empty')
            .max(64, 'Column name must be less than 64 characters'),
        type: unionType([columnTypeSchema, stringType()]),
        defaultValue: stringType().optional(),
        isPrimaryKey: booleanType().optional(),
        isNullable: booleanType(),
        isUnique: booleanType(),
    });
    const tableSchema = objectType({
        schemaName: stringType().optional(),
        tableName: stringType()
            .min(1, 'Table name cannot be empty')
            .max(64, 'Table name must be less than 64 characters'),
        columns: arrayType(columnSchema).min(1, 'At least one column is required'),
        // Foreign keys are table-level, one entry per constraint.
        foreignKeys: arrayType(foreignKeySchema).optional(),
        recordCount: numberType().optional(),
        createdAt: stringType().optional(),
        updatedAt: stringType().optional(),
    });
    const databaseSchemaInfoSchema = objectType({
        name: stringType(),
        isProtected: booleanType(),
    });
    // Database Metadata Object Schemas
    const databaseFunctionSchema = objectType({
        functionName: stringType(),
        functionDef: stringType(),
        kind: stringType(),
    });
    const databaseIndexSchema = objectType({
        tableName: stringType(),
        indexName: stringType(),
        indexDef: stringType(),
        isUnique: booleanType().nullable(),
        isPrimary: booleanType().nullable(),
    });
    const databasePolicySchema = objectType({
        tableName: stringType(),
        policyName: stringType(),
        cmd: stringType(),
        roles: arrayType(stringType()),
        qual: stringType().nullable(),
        withCheck: stringType().nullable(),
    });
    const databaseTriggerSchema = objectType({
        tableName: stringType(),
        triggerName: stringType(),
        actionTiming: stringType(),
        eventManipulation: stringType(),
        actionOrientation: stringType(),
        actionCondition: stringType().nullable(),
        actionStatement: stringType(),
    });
    const migrationSchema = objectType({
        version: stringType()
            .regex(/^\d{1,64}$/, 'Migration version must be a numeric string of at most 64 digits (e.g. 0001 or 20260418091500).'),
        name: stringType().min(1),
        statements: arrayType(stringType()).min(1),
        createdAt: stringType(),
    });
    const databaseBackupSchema = objectType({
        id: stringType(),
        name: stringType().nullable(),
        triggerSource: enumType(['manual', 'scheduled']),
        status: enumType(['running', 'completed', 'failed']),
        sizeBytes: numberType().nullable(),
        errorMessage: stringType().nullable(),
        createdAt: stringType(),
        completedAt: stringType().nullable(),
        createdBy: stringType().nullable(),
    });

    tableSchema
        .pick({
        tableName: true,
        columns: true,
        foreignKeys: true,
    })
        .extend({
        rlsEnabled: booleanType().default(true),
    });
    tableSchema
        .pick({
        schemaName: true,
        tableName: true,
        columns: true,
    })
        .extend({
        message: stringType(),
        autoFields: arrayType(stringType()),
        nextActions: stringType(),
    });
    objectType({
        addColumns: arrayType(columnSchema).optional(),
        dropColumns: arrayType(stringType()).optional(),
        updateColumns: arrayType(objectType({
            columnName: stringType(),
            defaultValue: stringType().optional(),
            newColumnName: stringType()
                .min(1, 'New column name cannot be empty')
                .max(64, 'New column name must be less than 64 characters')
                .optional(),
        }))
            .optional(),
        // Each entry is a full foreign-key constraint (composite keys are one entry).
        addForeignKeys: arrayType(foreignKeySchema).optional(),
        // Constraint names to drop.
        dropForeignKeys: arrayType(stringType()).optional(),
        renameTable: objectType({
            newTableName: stringType()
                .min(1, 'New table name cannot be empty')
                .max(64, 'New table name must be less than 64 characters'),
        })
            .optional(),
    });
    objectType({
        schemaName: stringType().optional(),
        message: stringType(),
        tableName: stringType(),
        operations: arrayType(stringType()),
    });
    objectType({
        schemaName: stringType().optional(),
        message: stringType(),
        tableName: stringType(),
        nextActions: stringType(),
    });
    // Raw SQL Schemas
    objectType({
        query: stringType().min(1, 'Query is required'),
        params: arrayType(unknownType()).optional(),
        /**
         * Whether to execute EXPLAIN (FORMAT JSON, ANALYZE, BUFFERS) on the query.
         * This is restricted to read-only SELECT queries to maintain authorization parity
         * and prevent database sequence or state mutations.
         */
        explain: booleanType().optional(),
    });
    objectType({
        rows: arrayType(recordType(stringType(), unknownType())),
        rowCount: numberType().nullable(),
        fields: arrayType(objectType({
            name: stringType(),
            dataTypeID: numberType(),
        }))
            .optional(),
    });
    // Export Schemas
    objectType({
        tables: arrayType(stringType()).optional(),
        format: enumType(['sql', 'json']).default('sql'),
        includeData: booleanType().default(true),
        includeFunctions: booleanType().default(false),
        includeSequences: booleanType().default(false),
        includeViews: booleanType().default(false),
        rowLimit: numberType().int().positive().max(10000).default(1000),
    });
    const exportJsonDataSchema = objectType({
        timestamp: stringType(),
        tables: recordType(stringType(), objectType({
            schema: arrayType(objectType({
                columnName: stringType(),
                dataType: stringType(),
                characterMaximumLength: numberType().nullable(),
                isNullable: stringType(),
                columnDefault: stringType().nullable(),
            })),
            indexes: arrayType(objectType({
                indexname: stringType(),
                indexdef: stringType(),
                isUnique: booleanType().nullable(),
                isPrimary: booleanType().nullable(),
            })),
            // Table-level foreign keys: one entry per constraint (composite keys list
            // multiple column mappings), consistent with the rest of the schema model.
            foreignKeys: arrayType(foreignKeySchema),
            rlsEnabled: booleanType().optional(),
            policies: arrayType(objectType({
                policyname: stringType(),
                cmd: stringType(),
                roles: arrayType(stringType()),
                qual: stringType().nullable(),
                withCheck: stringType().nullable(),
            })),
            triggers: arrayType(objectType({
                triggerName: stringType(),
                actionTiming: stringType(),
                eventManipulation: stringType(),
                actionOrientation: stringType(),
                actionCondition: stringType().nullable(),
                actionStatement: stringType(),
                newTable: stringType().nullable(),
                oldTable: stringType().nullable(),
            })),
            rows: arrayType(recordType(stringType(), unknownType())).optional(),
            recordCount: numberType().optional(),
        })),
        functions: arrayType(objectType({
            functionName: stringType(),
            functionDef: stringType(),
            kind: stringType(),
        })),
        sequences: arrayType(objectType({
            sequenceName: stringType(),
            startValue: stringType(),
            increment: stringType(),
            minValue: stringType().nullable(),
            maxValue: stringType().nullable(),
            cycle: stringType(),
        })),
        views: arrayType(objectType({
            viewName: stringType(),
            definition: stringType(),
        })),
    });
    objectType({
        format: enumType(['sql', 'json']),
        data: unionType([stringType(), exportJsonDataSchema]),
        timestamp: stringType(),
    });
    // Import Schemas
    objectType({
        truncate: unionType([
            booleanType(),
            stringType().transform((val) => {
                if (val === 'true')
                    return true;
                if (val === 'false')
                    return false;
                throw new Error('Invalid boolean string');
            }),
        ])
            .default(false),
    });
    objectType({
        success: booleanType(),
        message: stringType(),
        filename: stringType(),
        tables: arrayType(stringType()),
        rowsImported: numberType(),
        fileSize: numberType(),
    });
    // Bulk Upsert Schemas
    objectType({
        schema: stringType().default('public'),
        table: stringType().min(1, 'Table name is required'),
        upsertKey: stringType().optional(),
        // Note: File handling is done at the API layer via multipart/form-data
    });
    objectType({
        success: booleanType(),
        message: stringType(),
        table: stringType(),
        rowsAffected: numberType(),
        totalRecords: numberType(),
        filename: stringType(),
    });
    const adminTableRecordSchema = recordType(stringType(), unknownType());
    objectType({
        columnName: stringType().trim().min(1, 'Column name is required'),
        direction: enumType(['asc', 'desc']),
    });
    objectType({
        limit: coerce.number().int().min(1).max(500).default(50),
        offset: coerce.number().int().min(0).default(0),
        search: stringType().trim().optional(),
        sort: stringType().trim().optional(),
        filterColumn: stringType().trim().optional(),
        filterValue: stringType().optional(),
    })
        .refine((value) => (value.filterColumn === undefined && value.filterValue === undefined) ||
        (value.filterColumn !== undefined && value.filterValue !== undefined), {
        message: 'filterColumn and filterValue must be provided together.',
        path: ['filterColumn'],
    });
    objectType({
        column: unionType([stringType().trim().min(1), arrayType(stringType().trim().min(1)).min(1)]),
        value: unionType([stringType(), arrayType(stringType()).min(1)]),
    })
        .refine((data) => {
        const cols = Array.isArray(data.column) ? data.column : [data.column];
        const vals = Array.isArray(data.value) ? data.value : [data.value];
        return cols.length === vals.length;
    }, {
        message: 'column and value must have the same number of entries',
        path: ['value'],
    });
    arrayType(adminTableRecordSchema)
        .min(1, 'At least one record is required');
    // A primary-key value. Restricted to scalar types that survive a JSON round-trip
    // and that node-postgres can bind as a query parameter, plus `null`.
    // `null` is matched with `col IS NULL` (not `col = NULL`) by the record service,
    // so it correctly identifies rows in keyless tables whose fallback identity (all
    // columns) includes a genuinely-null column. On a real (NOT NULL) primary key a
    // null value simply matches no row, surfacing as a clear "record not found".
    const adminTableRecordPkValueSchema = unionType([
        stringType(),
        numberType(),
        booleanType(),
        nullType(),
    ]);
    // A single record's primary key as a map of pk column name -> value.
    // Supports composite primary keys (more than one column).
    const adminTableRecordPrimaryKeySchema = recordType(stringType().trim().min(1, 'Primary key column is required'), adminTableRecordPkValueSchema)
        .refine((key) => Object.keys(key).length > 0, {
        message: 'Primary key must include at least one column.',
    });
    // The columns to set on update (at least one).
    const adminTableRecordUpdateDataSchema = adminTableRecordSchema.refine((record) => Object.keys(record).length > 0, {
        message: 'At least one field is required.',
    });
    // Update request body: the primary-key tuple identifying the row plus the columns
    // to set. Carried in the body (not the query string) so composite keys are
    // validated structurally, e.g. { "pkKeys": {"tenant_id":"t1","item_id":"i2"}, "data": {...} }.
    objectType({
        pkKeys: adminTableRecordPrimaryKeySchema,
        data: adminTableRecordUpdateDataSchema,
    });
    // Delete request body: one primary-key tuple per record to delete,
    // e.g. { "pkKeys": [{"tenant_id":"t1","item_id":"i2"},{"tenant_id":"t1","item_id":"i3"}] }.
    objectType({
        pkKeys: arrayType(adminTableRecordPrimaryKeySchema).min(1, 'At least one primary key is required'),
    });
    adminTableRecordSchema.nullable();
    arrayType(adminTableRecordSchema);
    objectType({
        data: arrayType(adminTableRecordSchema),
        pagination: objectType({
            offset: numberType().int().min(0),
            limit: numberType().int().min(1),
            total: numberType().int().min(0),
        }),
    });
    objectType({
        deletedCount: numberType().int().min(0),
    });
    objectType({
        version: stringType()
            .regex(/^\d{1,64}$/, 'Migration version must be a numeric string of at most 64 digits (e.g. 0001 or 20260418091500).'),
        name: stringType()
            .trim()
            .min(1, 'Migration name is required')
            .refine((value) => value.length === 0 || /^[a-z0-9-]+$/.test(value), {
            message: 'Use lowercase letters, numbers, and hyphens only.',
        }),
        sql: stringType().trim().min(1, 'Migration SQL is required'),
    });
    migrationSchema.extend({
        message: stringType(),
    });
    // Database Metadata Response Schemas
    objectType({
        functions: arrayType(databaseFunctionSchema),
    });
    objectType({
        schemas: arrayType(databaseSchemaInfoSchema),
    });
    objectType({
        indexes: arrayType(databaseIndexSchema),
    });
    objectType({
        policies: arrayType(databasePolicySchema),
    });
    objectType({
        triggers: arrayType(databaseTriggerSchema),
    });
    objectType({
        migrations: arrayType(migrationSchema),
    });
    // Database Backup Schemas
    objectType({
        name: stringType()
            .trim()
            .min(1, 'Backup name cannot be empty')
            .max(64, 'Backup name must be less than 64 characters')
            .optional(),
    });
    objectType({
        name: stringType()
            .trim()
            .min(1, 'Backup name cannot be empty')
            .max(64, 'Backup name must be less than 64 characters')
            .nullable(),
    });
    objectType({
        backups: arrayType(databaseBackupSchema),
    });
    objectType({
        message: stringType(),
    });
    objectType({
        message: stringType(),
    });

    // Secret metadata (without value - for listing)
    const secretSchema = objectType({
        id: stringType(),
        key: stringType(),
        isActive: booleanType(),
        isReserved: booleanType(),
        lastUsedAt: stringType().nullable(),
        expiresAt: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });

    // GET /secrets - List all secrets
    objectType({
        secrets: arrayType(secretSchema),
    });
    // GET /secrets/:key - Get secret value
    objectType({
        key: stringType(),
        value: stringType(),
    });
    // POST /secrets - Create secret (user-facing API)
    objectType({
        key: stringType().regex(/^[A-Z0-9_]+$/, 'Use uppercase letters, numbers, and underscores only'),
        value: stringType().min(1, 'Value is required'),
    });
    objectType({
        success: literalType(true),
        message: stringType(),
        id: stringType(),
    });
    objectType({
        success: literalType(true),
        message: stringType(),
    });
    // DELETE /secrets/:key - Delete secret
    objectType({
        success: literalType(true),
        message: stringType(),
    });
    // POST /secrets/api-key/rotate - Rotate admin API key (max 7-day grace period)
    objectType({
        gracePeriodHours: coerce.number().int().nonnegative().max(168).optional(),
    });
    objectType({
        success: literalType(true),
        message: stringType(),
        apiKey: stringType(),
        oldKeyExpiresAt: stringType(),
    });
    // POST /secrets/anon-key/rotate - Rotate anon key.
    // Anon keys are embedded in deployed frontends and mobile binaries, so the
    // grace ceiling is much longer than the admin API key's (max 30 days).
    objectType({
        gracePeriodHours: coerce.number().int().nonnegative().max(720).optional(),
    });
    objectType({
        success: literalType(true),
        message: stringType(),
        anonKey: stringType(),
        oldKeyExpiresAt: stringType(),
    });

    const storageFileSchema = objectType({
        key: stringType(),
        bucket: stringType(),
        size: numberType(),
        mimeType: stringType().optional(),
        uploadedAt: stringType(),
        url: stringType(),
    });
    const storageBucketSchema = objectType({
        name: stringType(),
        public: booleanType(),
        createdAt: stringType(),
    });
    objectType({
        id: stringType().uuid(),
        maxFileSizeMb: numberType().int().positive(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });

    objectType({
        bucketName: stringType().min(1, 'Bucket name cannot be empty'),
        isPublic: booleanType().default(true),
    });
    objectType({
        isPublic: booleanType(),
    });
    objectType({
        objects: arrayType(storageFileSchema),
        pagination: objectType({
            offset: numberType(),
            limit: numberType(),
            total: numberType(),
        }),
    });
    objectType({
        keys: arrayType(stringType().min(1, 'Object key cannot be empty'))
            .min(1, 'At least one object key is required')
            .max(1000, 'Cannot delete more than 1000 objects at once'),
    });
    const deleteObjectResultSchema = objectType({
        key: stringType(),
        status: enumType(['deleted', 'notFound', 'failed']),
        message: stringType().optional(),
    });
    objectType({
        results: arrayType(deleteObjectResultSchema),
    });
    // Upload strategy schemas
    objectType({
        // The object key to upload to. Uploading to an existing key replaces it
        // (standard PUT semantics). Callers that want a server-generated unique
        // key use POST /objects instead.
        filename: stringType().min(1, 'Filename cannot be empty'),
        contentType: stringType().optional(),
        size: numberType().optional(),
    });
    objectType({
        method: enumType(['presigned', 'direct']),
        uploadUrl: stringType(),
        fields: recordType(stringType()).optional(),
        key: stringType(),
        confirmRequired: booleanType(),
        confirmUrl: stringType().optional(),
        expiresAt: dateType().optional(),
    });
    // Download strategy schemas
    // download-strategy is a GET endpoint with no request body; expiry is
    // auto-calculated server-side from bucket visibility.
    objectType({
        method: enumType(['presigned', 'direct']),
        url: stringType(),
        expiresAt: dateType().optional(),
        headers: recordType(stringType()).optional(),
    });
    // Confirm upload schema
    objectType({
        size: numberType(),
        contentType: stringType().optional(),
        etag: stringType().optional(),
    });
    objectType({
        maxFileSizeMb: numberType()
            .int()
            .min(1, 'Must be at least 1 MB')
            .max(200, 'Must be at most 200 MB'),
    });

    const s3AccessKeySchema = objectType({
        id: stringType().uuid(),
        accessKeyId: stringType().regex(/^INSF[A-Z0-9]{16}$/, 'Invalid access key id format'),
        description: stringType().nullable(),
        createdAt: stringType(),
        lastUsedAt: stringType().nullable(),
    });
    s3AccessKeySchema.extend({
        secretAccessKey: stringType().length(40, 'Secret must be 40 characters'),
    });
    objectType({
        description: stringType().max(200).optional(),
    });
    objectType({
        endpoint: stringType(),
        region: stringType(),
        // Whether the gateway is usable on this deployment (requires an S3-backed
        // storage provider). Defaults to true so older backends without the field
        // keep the previous cloud behavior.
        available: booleanType().default(true),
    });

    /**
     * Core auth entity schemas (PostgreSQL structure)
     * These define the fundamental auth data models
     */
    // ============================================================================
    // Base field schemas
    // ============================================================================
    const userIdSchema = stringType().uuid('Invalid user ID format');
    const emailSchema = stringType().email('Invalid email format').toLowerCase().trim();
    const passwordSchema = stringType();
    const nameSchema = stringType()
        .trim()
        .min(1, 'Name is required')
        .max(100, 'Name must be less than 100 characters');
    const usernameSchema = stringType()
        .trim()
        .min(1, 'Username is required')
        .max(100, 'Username must be at most 100 characters');
    const roleSchema = enumType(['anon', 'authenticated', 'project_admin']);
    const verificationMethodSchema = enumType(['code', 'link']);
    /**
     * User profile schema with default fields and passthrough for custom fields
     * Note: Using snake_case for fields as they are stored directly in PostgreSQL JSONB
     */
    const profileSchema = objectType({
        name: stringType().optional(),
        avatar_url: stringType().url().optional(),
    })
        .passthrough();
    // ============================================================================
    // Core entity schemas
    // ============================================================================
    /**
     * User entity schema - represents the auth.users table in PostgreSQL
     */
    const userSchema = objectType({
        id: userIdSchema,
        email: emailSchema,
        emailVerified: booleanType(),
        providers: arrayType(stringType()).optional(),
        createdAt: stringType(), // PostgreSQL timestamp
        updatedAt: stringType(), // PostgreSQL timestamp
        profile: profileSchema.nullable(), // User profile data (name, avatar_url, bio, etc.)
        metadata: recordType(unknownType()).nullable(), // System metadata (device ID, login IP, etc.)
    });
    const adminSchema = objectType({
        sub: stringType().min(1),
    });
    /**
     * OAuth state for redirect handling
     */
    const oAuthProvidersSchema = enumType([
        'google',
        'github',
        'discord',
        'linkedin',
        'facebook',
        'instagram',
        'tiktok',
        'apple',
        'x',
        'spotify',
        'microsoft',
    ]);
    objectType({
        provider: oAuthProvidersSchema,
        redirectUri: stringType().url().optional(),
    });
    // OAuth provider configuration schema
    const oAuthConfigSchema = objectType({
        id: stringType().uuid(),
        provider: oAuthProvidersSchema,
        clientId: stringType().optional(),
        scopes: arrayType(stringType()).optional(),
        redirectUri: stringType().optional(),
        useSharedKey: booleanType(),
        createdAt: stringType(), // PostgreSQL timestamp
        updatedAt: stringType(), // PostgreSQL timestamp
    });
    /**
     * Regex to validate allowed redirect URL patterns.
     *
     * Accepts standard URLs **and** Supabase-compatible glob patterns:
     * - `*`   in the hostname position (`https://*.example.com`)
     * - `*`   in path segments       (`https://example.com/*`)
     * - `**`  for recursive paths    (`https://example.com/**`)
     * - `?`   single-char wildcard   (`https://example.com/?session=?`)
     * - `[…]` character ranges       (`https://example.com/[a-z]*`)
     *
     * Protocol must be explicit (http/https or a custom scheme).
     * Glob characters are NOT allowed in the protocol itself.
     *
     * For non-IPv6 hosts a lookahead requires at least one alphanumeric character
     * in the host portion, so degenerate inputs like `https://`, `https://:8080`,
     * or `https://*.` are rejected. IPv6 hosts are validated via the bracketed
     * `\[[0-9A-Fa-f:.]+\]` alternative which already enforces a non-empty host.
     */
    const allowedRedirectUrlsRegex = /^(?:(?:https?:\/\/)(?:(?=[^\s/:?#]*[a-zA-Z0-9])(?:(?:\*\.)?[^\s/:?#*[\]]*(?:\*[^\s/:?#*[\]]*)*|(?:\*\.)?[^\s/:?#]+)|\[[0-9A-Fa-f:.]+\])(?::\d+)?(?:\/[^\s]*)?|(?!(?:https?|javascript|data|file|vbscript):)[a-zA-Z][a-zA-Z0-9+.-]*:(?:\/\/[^\s/]+(?:\/[^\s]*)?|\/[^\s]*))$/i;
    // Email authentication configuration schema
    const authConfigSchema = objectType({
        id: stringType().uuid(),
        requireEmailVerification: booleanType(),
        passwordMinLength: numberType().min(4).max(128),
        requireNumber: booleanType(),
        requireLowercase: booleanType(),
        requireUppercase: booleanType(),
        requireSpecialChar: booleanType(),
        verifyEmailMethod: verificationMethodSchema,
        resetPasswordMethod: verificationMethodSchema,
        allowedRedirectUrls: arrayType(stringType().regex(allowedRedirectUrlsRegex, { message: 'Invalid URL or wildcard URL' }))
            .optional()
            .nullable(),
        // When true, public sign-up endpoints (POST /api/auth/users and first-time OAuth)
        // are rejected. Admin-authenticated user creation is unaffected.
        disableSignup: booleanType(),
        createdAt: stringType(), // PostgreSQL timestamp
        updatedAt: stringType(), // PostgreSQL timestamp
    });
    // SMTP configuration schema
    const smtpConfigSchema = objectType({
        id: stringType().uuid(),
        enabled: booleanType(),
        host: stringType(),
        port: numberType().int(),
        username: stringType(),
        hasPassword: booleanType(), // Never expose actual password
        senderEmail: stringType(),
        senderName: stringType(),
        minIntervalSeconds: numberType().int().min(0),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    // Email template schema
    const emailTemplateSchema = objectType({
        id: stringType().uuid(),
        templateType: stringType(),
        subject: stringType(),
        bodyHtml: stringType(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    /**
     * JWT token payload schema
     */
    objectType({
        sub: stringType().min(1), // Subject: user ID for users, namespaced subject for project admins
        email: emailSchema.optional(),
        role: roleSchema,
        iat: numberType().optional(), // Issued at
        exp: numberType().optional(), // Expiration
    });
    // ============================================================================
    // Custom OAuth provider schemas
    // ============================================================================
    const customOAuthKeySchema = stringType()
        .min(1)
        .max(64)
        .regex(/^[a-z0-9_-]+$/, 'Key must contain only lowercase letters, numbers, hyphens, and underscores');
    const customOAuthConfigSchema = objectType({
        id: stringType().uuid(),
        key: customOAuthKeySchema,
        name: stringType().min(1),
        discoveryEndpoint: stringType().url(),
        clientId: stringType().min(1),
        createdAt: stringType(),
        updatedAt: stringType(),
    });

    // ============================================================================
    // Common schemas
    // ============================================================================
    /**
     * Pagination parameters shared across list endpoints
     */
    const paginationSchema = objectType({
        limit: stringType().optional(),
        offset: stringType().optional(),
    });
    /**
     * A 6-digit numeric one-time code (email OTP, verification, reset).
     * `label` customizes the validation message for the field it guards.
     */
    const sixDigitCodeSchema = (label) => stringType().regex(/^\d{6}$/, `${label} must be a 6-digit numeric code`);
    /**
     * POST /api/auth/users - Create user
     * redirectTo is used only for link-based email verification and must be allowlisted.
     */
    objectType({
        email: emailSchema,
        password: passwordSchema,
        name: nameSchema.optional(),
        redirectTo: stringType().url().optional(),
        autoConfirm: booleanType().optional(),
    });
    /**
     * POST /api/auth/sessions - Create a session with a password or email OTP.
     * Existing password clients may omit method; it defaults to password.
     */
    const passwordSessionRequestSchema = objectType({
        method: literalType('password'),
        email: emailSchema,
        password: passwordSchema,
    });
    const otpSessionRequestSchema = objectType({
        method: literalType('otp'),
        email: emailSchema,
        otp: sixDigitCodeSchema('OTP code'),
        name: nameSchema.optional(),
    });
    preprocessType((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return value;
        }
        // Treat an absent, null, or undefined method as the legacy password flow.
        // A present-but-invalid method still fails the discriminated union below.
        const record = value;
        if (record.method === undefined || record.method === null) {
            return { ...record, method: 'password' };
        }
        return value;
    }, discriminatedUnionType('method', [passwordSessionRequestSchema, otpSessionRequestSchema]));
    /**
     * POST /api/auth/email/send-otp - Send a sign-in OTP
     */
    objectType({
        email: emailSchema,
    });
    /**
     * POST /api/auth/admin/sessions - Create admin session
     */
    objectType({
        username: usernameSchema,
        password: passwordSchema,
    });
    /**
     * POST /api/auth/refresh - Refresh user session
     * POST /api/auth/admin/refresh - Refresh dashboard admin session
     * Non-web clients send refreshToken in the request body
     */
    objectType({
        refreshToken: stringType().min(1, 'refreshToken is required'),
    });
    objectType({
        code: stringType(),
    });
    /**
     * GET /api/auth/users - List users (query parameters)
     */
    paginationSchema
        .extend({
        search: stringType().optional(),
    })
        .optional();
    /**
     * DELETE /api/auth/users - Delete users (batch)
     */
    objectType({
        userIds: arrayType(userIdSchema).min(1, 'At least one user ID is required'),
    });
    /**
     * PATCH /api/auth/profiles/current - Update current user's profile
     */
    objectType({
        profile: recordType(unknownType()),
    });
    /**
     * POST /api/auth/email/send-verification - Send verification email (code or link based on config)
     * redirectTo is used only for link-based email verification and must be allowlisted.
     */
    objectType({
        email: emailSchema,
        redirectTo: stringType().url().optional(),
    });
    /**
     * POST /api/auth/email/verify - Verify email with a 6-digit code
     * Link verification uses GET /api/auth/email/verify-link instead.
     * The link flow redirects with insforge_status / insforge_type query params and does not create a frontend session.
     */
    objectType({
        email: emailSchema,
        otp: sixDigitCodeSchema('OTP code'),
    });
    /**
     * POST /api/auth/email/send-reset-password - Send reset password email (code or link based on config)
     * redirectTo is used only for link-based password reset and must be allowlisted.
     */
    objectType({
        email: emailSchema,
        redirectTo: stringType().url().optional(),
    });
    /**
     * POST /api/auth/email/exchange-reset-password-token - Exchange reset password code for reset token
     * Used in two-step password reset flow (code method only): exchange code for token, then reset password with token
     */
    objectType({
        email: emailSchema,
        code: sixDigitCodeSchema('Reset password code'),
    });
    /**
     * POST /api/auth/email/reset-password - Reset password with token
     * Token can be:
     * - Magic link token (from send-reset-password endpoint when method is 'link')
     * - Reset token (from exchange-reset-password-token endpoint after code verification)
     * Both use RESET_PASSWORD purpose and are verified the same way
     * The link flow redirects with token / insforge_status / insforge_type query params.
     */
    objectType({
        newPassword: passwordSchema,
        otp: stringType().min(1, 'OTP/token is required'),
    });
    // ============================================================================
    // Response schemas
    // ============================================================================
    /**
     * Response for POST /api/auth/users
     * For mobile/desktop clients: refreshToken is returned in body instead of cookie
     */
    objectType({
        user: userSchema.optional(),
        accessToken: stringType().nullable(),
        requireEmailVerification: booleanType().optional(),
        csrfToken: stringType().nullable().optional(),
        refreshToken: stringType().optional(), // For mobile/desktop clients (no cookies)
    });
    /**
     * Response for POST /api/auth/sessions
     * For mobile/desktop clients: refreshToken is returned in body instead of cookie
     */
    objectType({
        user: userSchema,
        accessToken: stringType(),
        csrfToken: stringType().nullable().optional(),
        refreshToken: stringType().optional(), // For mobile/desktop clients (no cookies)
    });
    /**
     * Response for POST /api/auth/email/verify
     * For mobile/desktop clients: refreshToken is returned in body instead of cookie
     */
    objectType({
        user: userSchema,
        accessToken: stringType(),
        csrfToken: stringType().nullable().optional(),
        refreshToken: stringType().optional(), // For mobile/desktop clients (no cookies)
    });
    /**
     * Response for POST /api/auth/refresh
     * Returns new access token after token refresh
     * For web clients: csrfToken is returned (refresh token is in cookie)
     * For mobile/desktop clients: refreshToken is returned in body
     */
    objectType({
        accessToken: stringType(),
        user: userSchema,
        csrfToken: stringType().optional(), // For web clients (cookie-based)
        refreshToken: stringType().optional(), // For mobile/desktop clients (no cookies)
    });
    /**
     * Response for POST /api/auth/email/exchange-reset-password-token
     * Returns reset token that can be used to reset password
     */
    objectType({
        token: stringType(),
        expiresAt: stringType().datetime(),
    });
    /**
     * Response for POST /api/auth/email/reset-password
     * Includes success message
     */
    objectType({
        message: stringType(),
    });
    /**
     * Response for POST /api/auth/admin/sessions
     */
    objectType({
        admin: adminSchema,
        accessToken: stringType(),
        csrfToken: stringType().nullable().optional(),
        refreshToken: stringType().optional(),
    });
    /**
     * Response for GET /api/auth/sessions/current
     */
    objectType({
        user: userSchema,
    });
    objectType({
        admin: adminSchema,
    });
    /**
     * Response for GET /api/auth/profiles/:userId - Get user profile
     */
    objectType({
        id: userIdSchema,
        profile: profileSchema.nullable(),
    });
    /**
     * Response for GET /api/auth/users
     */
    objectType({
        data: arrayType(userSchema),
        pagination: objectType({
            offset: numberType(),
            limit: numberType(),
            total: numberType(),
        }),
    });
    /**
     * Response for DELETE /api/auth/users
     */
    objectType({
        message: stringType(),
        deletedCount: numberType().int().nonnegative(),
    });
    /**
     * Response for GET /api/auth/v1/google-auth and GET /api/auth/v1/github-auth
     */
    objectType({
        authUrl: stringType().url(),
    });
    // ============================================================================
    // OAuth Configuration Management schemas
    // ============================================================================
    /**
     * POST /api/auth/oauth/configs - Create OAuth configuration
     */
    oAuthConfigSchema
        .omit({
        id: true,
        createdAt: true,
        updatedAt: true,
    })
        .extend({
        clientSecret: stringType().optional(),
    });
    /**
     * PUT /api/auth/oauth/configs/:provider - Update OAuth configuration
     */
    oAuthConfigSchema
        .omit({
        id: true,
        provider: true,
        createdAt: true,
        updatedAt: true,
    })
        .extend({
        clientSecret: stringType().optional(),
    })
        .partial();
    /**
     * PKCE character validation regex (RFC 7636 unreserved characters)
     * Allows: A-Z, a-z, 0-9, -, ., _, ~ (no padding)
     */
    const pkceRegex = /^[A-Za-z0-9._~-]+$/;
    /**
     * GET /api/auth/oauth/:provider - Initialize OAuth flow
     * Query params for PKCE flow as per RFC 7636
     * Note: code_challenge uses snake_case as per OAuth 2.0 PKCE specification
     */
    objectType({
        redirect_uri: stringType({ required_error: 'Redirect URI is required' }).url(),
        code_challenge: stringType()
            .min(43, 'Code challenge must be at least 43 characters')
            .max(128, 'Code challenge must be at most 128 characters')
            .regex(pkceRegex, 'Code challenge must be base64url encoded'),
    })
        .catchall(stringType());
    /**
     * POST /api/auth/oauth/exchange - Exchange OAuth code for tokens
     * Note: code_verifier uses snake_case as per OAuth 2.0 PKCE specification (RFC 7636)
     */
    objectType({
        code: stringType().min(1, 'Exchange code is required'),
        code_verifier: stringType()
            .min(43, 'Code verifier must be at least 43 characters')
            .max(128, 'Code verifier must be at most 128 characters')
            .regex(pkceRegex, 'Code verifier must be base64url encoded'),
    });
    /**
     * Response for GET /api/auth/oauth/configs
     */
    objectType({
        data: arrayType(oAuthConfigSchema),
        count: numberType(),
    });
    // ============================================================================
    // Authentication Configuration schemas
    // ============================================================================
    /**
     * PUT /api/auth/config - Update authentication configuration
     */
    authConfigSchema
        .omit({
        id: true,
        createdAt: true,
        updatedAt: true,
    })
        .partial();
    /**
     * Admin auth response — the full shape including admin-only fields. This is
     * the canonical source; the public response is derived from this by omitting
     * sensitive fields below. Re-exported as `authMetadataSchema` from
     * metadata.schema.ts for the admin-gated /api/metadata route.
     *
     * CONVENTION: new admin-only fields land in `authConfigSchema` and appear
     * here automatically. To expose a field publicly, REMOVE it from the .omit()
     * call in `getPublicAuthConfigResponseSchema`. This way the safer default
     * (admin-only) is what you get if you forget to think about it.
     */
    /**
     * SMTP slice for the admin metadata response. Excludes id/createdAt/updatedAt
     * (rendering metadata, not the row); password is never exposed — hasPassword
     * is the only signal admins get about credential presence.
     */
    const adminSmtpMetadataSchema = smtpConfigSchema.omit({
        id: true,
        createdAt: true,
        updatedAt: true,
    });
    const authConfigAdminResponseSchema = objectType({
        oAuthProviders: arrayType(oAuthProvidersSchema),
        customOAuthProviders: arrayType(customOAuthKeySchema),
        smtpConfig: adminSmtpMetadataSchema,
        ...authConfigSchema.omit({
            id: true,
            updatedAt: true,
            createdAt: true,
        }).shape,
    });
    /**
     * Response for GET /api/auth/public-config — admin response minus
     * admin-only fields. This route is unauthenticated, so anything sensitive
     * MUST be omitted here. SMTP host can leak internal infrastructure
     * (e.g. internal corp mail server), so the entire smtpConfig slice is
     * admin-only.
     */
    authConfigAdminResponseSchema.omit({
        allowedRedirectUrls: true,
        smtpConfig: true,
    });
    // ============================================================================
    // SMTP Configuration schemas
    // ============================================================================
    /**
     * PUT /api/auth/smtp-config - Upsert SMTP configuration
     */
    objectType({
        enabled: booleanType(),
        host: stringType().default(''),
        port: unionType([literalType(25), literalType(465), literalType(587), literalType(2525)], {
            errorMap: () => ({ message: 'Port must be one of: 25, 465, 587, 2525' }),
        }),
        username: stringType().default(''),
        password: stringType().min(1, 'SMTP password is required').optional(),
        senderEmail: stringType().default(''),
        senderName: stringType().default(''),
        minIntervalSeconds: numberType().int().min(0).default(60),
    })
        .superRefine((data, ctx) => {
        // When disabling custom SMTP, allow saving without filling in connection fields —
        // the user is opting out, so those values are irrelevant.
        if (!data.enabled) {
            return;
        }
        if (data.host.length < 1) {
            ctx.addIssue({
                code: ZodIssueCode.custom,
                path: ['host'],
                message: 'SMTP host is required',
            });
        }
        if (data.username.length < 1) {
            ctx.addIssue({
                code: ZodIssueCode.custom,
                path: ['username'],
                message: 'SMTP username is required',
            });
        }
        if (!stringType().email().safeParse(data.senderEmail).success) {
            ctx.addIssue({
                code: ZodIssueCode.custom,
                path: ['senderEmail'],
                message: 'Invalid sender email',
            });
        }
        if (data.senderName.length < 1) {
            ctx.addIssue({
                code: ZodIssueCode.custom,
                path: ['senderName'],
                message: 'Sender name is required',
            });
        }
    });
    // ============================================================================
    // Email Template schemas
    // ============================================================================
    /**
     * PUT /api/auth/email-templates/:type - Update email template
     */
    objectType({
        subject: stringType().min(1, 'Subject is required'),
        bodyHtml: stringType().min(1, 'Template body is required'),
    });
    /**
     * Response for GET /api/auth/email-templates
     */
    objectType({
        data: arrayType(emailTemplateSchema),
    });
    // ============================================================================
    // Error response schema
    // ============================================================================
    /**
     * Standard error response format for auth endpoints
     */
    objectType({
        error: stringType(),
        message: stringType(),
        statusCode: numberType().int(),
        nextActions: stringType().optional(),
    });
    // ============================================================================
    // Custom OAuth Configuration Management schemas
    // ============================================================================
    customOAuthConfigSchema
        .omit({ id: true, createdAt: true, updatedAt: true })
        .extend({
        clientSecret: stringType().min(1, 'Client secret is required'),
    });
    customOAuthConfigSchema
        .omit({ id: true, key: true, createdAt: true, updatedAt: true })
        .extend({
        clientSecret: stringType().min(1).optional(),
    })
        .partial();
    objectType({
        data: arrayType(customOAuthConfigSchema),
        count: numberType(),
    });

    // ============================================================================
    // Sender Type
    // ============================================================================
    const senderTypeSchema = enumType(['system', 'user']);
    // ============================================================================
    // Channel Schema
    // ============================================================================
    const realtimeChannelSchema = objectType({
        id: stringType().uuid(),
        pattern: stringType().min(1),
        description: stringType().nullable(),
        webhookUrls: arrayType(stringType().url()).nullable(),
        enabled: booleanType(),
        createdAt: stringType().datetime(),
        updatedAt: stringType().datetime(),
    });
    // ============================================================================
    // Message Schema
    // ============================================================================
    const realtimeMessageSchema = objectType({
        id: stringType().uuid(),
        eventName: stringType().min(1),
        channelId: stringType().uuid().nullable(),
        channelName: stringType().min(1),
        payload: recordType(stringType(), unknownType()),
        senderType: senderTypeSchema,
        senderId: stringType().uuid().nullable(),
        wsAudienceCount: numberType().int().min(0),
        whAudienceCount: numberType().int().min(0),
        whDeliveredCount: numberType().int().min(0),
        createdAt: stringType().datetime(),
    });
    // ============================================================================
    // Config Schema
    // ============================================================================
    const realtimeConfigSchema = objectType({
        retentionDays: numberType().int().positive().nullable(),
    });
    // ============================================================================
    // WebSocket Event Payloads (for SDK/frontend)
    // ============================================================================
    /**
     * Payload for realtime:subscribe client event
     */
    objectType({
        channel: stringType().min(1), // The resolved channel instance, e.g., "order:123"
    });
    objectType({
        channel: stringType().min(1), // The resolved channel instance, e.g., "order:123"
    });
    /**
     * Payload for realtime:publish client event
     */
    objectType({
        channel: stringType().min(1),
        event: stringType().min(1),
        payload: recordType(stringType(), unknownType()),
    });
    // ============================================================================
    // Presence Schemas
    // ============================================================================
    /**
     * A member present in a realtime channel.
     * Presence is ephemeral — tracked in-memory, not persisted to the database.
     * `presenceId` is the user ID for `type: 'user'` and the socket ID for `type: 'anonymous'`.
     */
    enumType(['user', 'anonymous']);
    const basePresenceMemberSchema = objectType({
        presenceId: stringType().min(1),
        joinedAt: stringType().datetime(),
    });
    const presenceUserMemberSchema = basePresenceMemberSchema.extend({
        type: literalType('user'),
    });
    const presenceAnonymousMemberSchema = basePresenceMemberSchema.extend({
        type: literalType('anonymous'),
    });
    const presenceMemberSchema = discriminatedUnionType('type', [
        presenceUserMemberSchema,
        presenceAnonymousMemberSchema,
    ]);
    /**
     * Initial presence state returned from a successful subscribe ack.
     */
    const presenceSnapshotSchema = objectType({
        members: arrayType(presenceMemberSchema),
    });
    /**
     * Response for subscribe operations (used in Socket.IO ack callbacks)
     */
    discriminatedUnionType('ok', [
        objectType({
            ok: literalType(true),
            channel: stringType().min(1),
            presence: presenceSnapshotSchema,
        }),
        objectType({
            ok: literalType(false),
            channel: stringType().min(1),
            error: objectType({
                code: stringType().min(1),
                message: stringType().min(1),
            }),
        }),
    ]);
    /**
     * Payload for realtime:error server event (for unsolicited errors like publish failures)
     */
    objectType({
        channel: stringType().optional(),
        code: stringType().min(1),
        message: stringType().min(1),
    });
    /**
     * Payload sent to webhook endpoints
     */
    objectType({
        messageId: stringType().uuid(),
        channel: stringType().min(1),
        eventName: stringType().min(1),
        payload: recordType(stringType(), unknownType()),
    });
    // ============================================================================
    // Socket Message Schema
    // ============================================================================
    /**
     * Meta object included in all socket messages
     */
    const socketMessageMetaSchema = objectType({
        channel: stringType().optional(), // Present for room broadcasts
        messageId: stringType().uuid(),
        senderType: senderTypeSchema,
        senderId: stringType().uuid().optional(),
        timestamp: stringType().datetime(),
    });
    /**
     * Base socket message schema (meta + passthrough for payload)
     */
    const socketMessageSchema = objectType({
        meta: socketMessageMetaSchema,
    })
        .passthrough();
    /**
     * Message for presence:join — broadcast when a new member becomes present
     */
    socketMessageSchema.extend({
        member: presenceMemberSchema,
    });
    /**
     * Message for presence:leave — broadcast when a member is no longer present
     */
    socketMessageSchema.extend({
        member: presenceMemberSchema,
    });

    // ============================================================================
    // Channel CRUD Schemas
    // ============================================================================
    // Create Channel
    objectType({
        pattern: stringType().min(1, 'Channel pattern is required'),
        description: stringType().optional(),
        webhookUrls: arrayType(stringType().url()).optional(),
        enabled: booleanType().optional().default(true),
    });
    // Update Channel
    objectType({
        pattern: stringType().min(1).optional(),
        description: stringType().optional(),
        webhookUrls: arrayType(stringType().url()).optional(),
        enabled: booleanType().optional(),
    });
    // List Channels
    arrayType(realtimeChannelSchema);
    // Delete Channel
    objectType({
        message: stringType(),
    });
    // ============================================================================
    // Message Schemas
    // ============================================================================
    // List Messages
    objectType({
        channelId: stringType().uuid().optional(),
        eventName: stringType().optional(),
        limit: coerce.number().int().min(1).max(1000).optional().default(100),
        offset: coerce.number().int().min(0).optional().default(0),
    });
    arrayType(realtimeMessageSchema);
    // Clear Messages
    objectType({
        deleted: numberType().int().min(0),
    });
    // Message Stats
    objectType({
        channelId: stringType().uuid().optional(),
        since: coerce.date().optional(),
    });
    objectType({
        totalMessages: numberType().int().min(0),
        whDeliveryRate: numberType().min(0).max(1),
        topEvents: arrayType(objectType({
            eventName: stringType(),
            count: numberType().int().min(0),
        })),
        retentionDays: realtimeConfigSchema.shape.retentionDays,
    });
    // ============================================================================
    // Permissions Schemas
    // ============================================================================
    const rlsPolicySchema = objectType({
        policyName: stringType(),
        tableName: stringType(),
        command: stringType(),
        roles: arrayType(stringType()),
        using: stringType().nullable(),
        withCheck: stringType().nullable(),
    });
    const realtimePermissionsResponseSchema = objectType({
        subscribe: objectType({
            policies: arrayType(rlsPolicySchema),
        }),
        publish: objectType({
            policies: arrayType(rlsPolicySchema),
        }),
    });

    // Admin metadata for /api/metadata/auth (gated behind verifyAdmin). Identical
    // shape to the canonical admin auth response — public response in
    // auth-api.schema.ts is derived from the same source by omitting sensitive
    // fields, so they can't drift.
    const authMetadataSchema = authConfigAdminResponseSchema;
    const databaseMetadataSchema = objectType({
        tables: arrayType(objectType({
            tableName: stringType(),
            recordCount: numberType(),
        })),
        totalSizeInGB: numberType(),
        hint: stringType().optional(),
    });
    const bucketMetadataSchema = storageBucketSchema.extend({
        objectCount: numberType().optional(),
    });
    const storageMetadataSchema = objectType({
        buckets: arrayType(bucketMetadataSchema),
        totalSizeInGB: numberType(),
    });
    const edgeFunctionMetadataSchema = objectType({
        slug: stringType(),
        name: stringType(),
        description: stringType().nullable(),
        status: stringType(),
    });
    const realtimeMetadataSchema = objectType({
        channels: arrayType(realtimeChannelSchema),
        permissions: realtimePermissionsResponseSchema,
    });
    /**
     * Deployments slice for the admin metadata response. Cloud-only: this slice
     * is omitted entirely in self-hosted backends (where custom slugs are not
     * available). The CLI's capability probe uses presence/absence of this slice
     * to decide whether to apply `[deployments]` TOML sections.
     *
     * `customSlug: null` means cloud + slug not set (project uses default URL).
     * Absent slice means self-host (feature doesn't exist).
     */
    const deploymentsMetadataSchema = objectType({
        customSlug: stringType().nullable(),
    });
    objectType({
        auth: authMetadataSchema,
        database: databaseMetadataSchema,
        storage: storageMetadataSchema,
        functions: arrayType(edgeFunctionMetadataSchema),
        realtime: realtimeMetadataSchema.optional(),
        deployments: deploymentsMetadataSchema.optional(),
        version: stringType().optional(),
    });
    // Database connection schemas
    const databaseConnectionParametersSchema = objectType({
        host: stringType(),
        port: numberType(),
        database: stringType(),
        user: stringType(),
        password: stringType(),
        sslmode: stringType(),
    });
    objectType({
        connectionURL: stringType(),
        parameters: databaseConnectionParametersSchema,
    });
    objectType({
        databasePassword: stringType(),
    });
    objectType({
        apiKey: stringType(),
    });
    objectType({
        anonKey: stringType(),
    });
    objectType({
        projectId: stringType().nullable(),
    });

    // OpenRouter can add modalities over time, so keep this intentionally open-ended.
    const modalitySchema = stringType().min(1);

    const DEFAULT_MAX_TOKENS_CAP = 16384;
    const getMaxTokensCap = () => {
        if (typeof process !== 'undefined' && process.env && process.env.MAX_COMPLETION_TOKENS) {
            const parsed = Number(process.env.MAX_COMPLETION_TOKENS);
            if (Number.isInteger(parsed) && parsed > 0)
                return parsed;
        }
        return DEFAULT_MAX_TOKENS_CAP;
    };
    // ============= Chat Completion Schemas =============
    // OpenAI-compatible content schemas
    const textContentSchema = objectType({
        type: literalType('text'),
        text: stringType(),
    });
    const imageContentSchema = objectType({
        type: literalType('image_url'),
        image_url: objectType({
            // URL can be either a public URL or base64-encoded data URI
            // Examples:
            // - Public URL: "https://example.com/image.jpg"
            // - Base64: "data:image/jpeg;base64,/9j/4AAQ..."
            url: stringType(),
            detail: enumType(['auto', 'low', 'high']).optional(),
        }),
    });
    const audioContentSchema = objectType({
        type: literalType('input_audio'),
        input_audio: objectType({
            // Base64-encoded audio data (direct URLs not supported for audio)
            data: stringType(),
            format: enumType(['wav', 'mp3', 'aiff', 'aac', 'ogg', 'flac', 'm4a']),
        }),
    });
    // File content schema for PDFs and other documents (OpenRouter format)
    const fileContentSchema = objectType({
        type: literalType('file'),
        file: objectType({
            // Filename with extension (e.g., "document.pdf")
            filename: stringType(),
            // File data can be:
            // - Public URL: "https://example.com/document.pdf"
            // - Base64 data URL: "data:application/pdf;base64,..."
            file_data: stringType(),
        }),
    });
    const contentSchema = unionType([
        textContentSchema,
        imageContentSchema,
        audioContentSchema,
        fileContentSchema,
    ]);
    // Tool function definition (OpenAI-compatible)
    const toolFunctionSchema = objectType({
        name: stringType(),
        description: stringType().optional(),
        parameters: recordType(unknownType()).optional(),
    });
    // Tool definition
    const toolSchema = objectType({
        type: literalType('function'),
        function: toolFunctionSchema,
    });
    // Tool choice - controls whether/which tool is called
    const toolChoiceSchema = unionType([
        enumType(['auto', 'none', 'required']),
        objectType({
            type: literalType('function'),
            function: objectType({ name: stringType() }),
        }),
    ]);
    // Tool call from assistant response
    const toolCallSchema = objectType({
        id: stringType(),
        type: literalType('function'),
        function: objectType({
            name: stringType(),
            arguments: stringType(),
        }),
    });
    // Chat message supports both OpenAI format and legacy format for backward compatibility
    const chatMessageSchema = objectType({
        role: enumType(['user', 'assistant', 'system', 'tool']),
        // Content can be a string or an array of content parts (OpenAI-compatible).
        // Nullable AND optional so an assistant tool-call message may omit it (per the
        // per-role rule enforced below); `formatMessages` coerces a missing assistant
        // content to null.
        content: unionType([stringType(), arrayType(contentSchema)]).nullish(),
        // Legacy format: separate images field (deprecated but supported for backward compatibility)
        images: arrayType(objectType({ url: stringType() })).optional(),
        // Tool calls made by the assistant
        tool_calls: arrayType(toolCallSchema).optional(),
        // Tool call ID for tool response messages
        tool_call_id: stringType().optional(),
    })
        .superRefine((message, ctx) => {
        // OpenAI only makes `content` optional on assistant messages (it may be
        // omitted when `tool_calls` is present). user / system / tool messages must
        // still carry the field, so an omitted `content` on those roles is rejected
        // here rather than silently reaching the provider as `undefined`. `null` stays
        // allowed for every role, matching the prior behavior.
        if (message.role !== 'assistant' && message.content === undefined) {
            ctx.addIssue({
                code: ZodIssueCode.custom,
                path: ['content'],
                message: `content is required for ${message.role} messages`,
            });
        }
    });
    // Web Search Plugin configuration for OpenRouter
    const webSearchPluginSchema = objectType({
        enabled: booleanType(),
        // Engine selection:
        // - "native": Always use provider's built-in web search (OpenAI, Anthropic, Perplexity, xAI)
        // - "exa": Use Exa's search API
        // - undefined: Auto-select (native if available, otherwise Exa)
        engine: enumType(['native', 'exa']).optional(),
        // Maximum number of search results (1-10, default: 5)
        maxResults: numberType().min(1).max(10).optional(),
        // Custom prompt for attaching search results to the message
        searchPrompt: stringType().optional(),
    });
    // File Parser Plugin configuration for OpenRouter PDF processing
    const fileParserPluginSchema = objectType({
        enabled: booleanType(),
        pdf: objectType({
            // PDF processing engine:
            // - "pdf-text": Best for well-structured PDFs with clear text content (Free)
            // - "mistral-ocr": Best for scanned documents or PDFs with images ($2 per 1,000 pages)
            // - "native": Only available for models that support file input natively (charged as input tokens)
            // If not specified, defaults to native if available, otherwise mistral-ocr
            engine: enumType(['pdf-text', 'mistral-ocr', 'native']).optional(),
        })
            .optional(),
    });
    objectType({
        model: stringType(),
        messages: arrayType(chatMessageSchema),
        temperature: numberType().min(0).max(2).optional(),
        // Cap output tokens to prevent abuse. Configurable via MAX_COMPLETION_TOKENS env var, defaults to 16,384.
        // Evaluated lazily per-request so dotenv loading order does not affect the cap.
        maxTokens: numberType()
            .int()
            .positive()
            .optional()
            .refine((val) => val === undefined || val <= getMaxTokensCap(), {
            message: 'Exceeds configured maximum token cap.',
        }),
        topP: numberType().min(0).max(1).optional(),
        stream: booleanType().optional(),
        // Web Search: Incorporate relevant web search results into the response
        // Results are returned in the annotations field
        webSearch: webSearchPluginSchema.optional(),
        // File Parser: Configure PDF processing for file content in messages
        // When files are included in messages, this controls how PDFs are parsed
        fileParser: fileParserPluginSchema.optional(),
        // Thinking/Reasoning mode: Enable extended reasoning capabilities
        // Appends ":thinking" to the model ID for chain-of-thought reasoning
        thinking: booleanType().optional(),
        // Tool calling: Define functions the AI can call
        tools: arrayType(toolSchema).optional(),
        // Tool choice: Control whether/which tool is called ('auto', 'none', 'required', or specific function)
        toolChoice: toolChoiceSchema.optional(),
        // Parallel tool calls: Allow the model to call multiple tools in parallel
        parallelToolCalls: booleanType().optional(),
    });
    // URL citation annotation from web search results
    const urlCitationAnnotationSchema = objectType({
        type: literalType('url_citation'),
        urlCitation: objectType({
            url: stringType(),
            title: stringType().optional(),
            content: stringType().optional(),
            // Character indices in the response text where this citation applies
            startIndex: numberType().optional(),
            endIndex: numberType().optional(),
        }),
    });
    // File annotation from PDF parsing results
    // Can be passed back in subsequent requests to skip re-parsing costs
    const fileAnnotationSchema = objectType({
        type: literalType('file'),
        file: objectType({
            filename: stringType(),
            // Parsed content from the PDF (used for caching)
            parsedContent: stringType().optional(),
            // Additional metadata from the parser
            metadata: recordType(unknownType()).optional(),
        }),
    });
    // Combined annotation schema for all annotation types
    const annotationSchema = unionType([urlCitationAnnotationSchema, fileAnnotationSchema]);
    objectType({
        text: stringType(),
        // Tool calls from the assistant (present when the model invokes tools)
        tool_calls: arrayType(toolCallSchema).optional(),
        // Annotations from web search or file parsing (can be URL citations or file annotations)
        annotations: arrayType(annotationSchema).optional(),
        metadata: objectType({
            model: stringType(),
            usage: objectType({
                promptTokens: numberType().optional(),
                completionTokens: numberType().optional(),
                totalTokens: numberType().optional(),
            })
                .optional(),
        })
            .optional(),
    });
    // ============= Embeddings Schemas =============
    objectType({
        model: stringType(),
        input: unionType([stringType(), arrayType(stringType())]),
        encoding_format: enumType(['float', 'base64']).optional(),
        dimensions: numberType().int().min(0).optional(),
    });
    const embeddingObjectSchema = objectType({
        object: literalType('embedding'),
        // Embedding can be number[] (float format) or string (base64 format)
        embedding: unionType([arrayType(numberType()), stringType()]),
        index: numberType(),
    });
    objectType({
        object: literalType('list'),
        data: arrayType(embeddingObjectSchema),
        metadata: objectType({
            model: stringType(),
            usage: objectType({
                promptTokens: numberType().optional(),
                totalTokens: numberType().optional(),
            })
                .optional(),
        })
            .optional(),
    });
    // ============= Image Generation Schemas =============
    objectType({
        model: stringType(),
        prompt: stringType(),
        images: arrayType(objectType({
            url: stringType(),
        }))
            .optional(),
    });
    objectType({
        text: stringType().optional(),
        images: arrayType(objectType({
            type: literalType('imageUrl'),
            imageUrl: stringType(),
        })),
        metadata: objectType({
            model: stringType(),
            usage: objectType({
                promptTokens: numberType().optional(),
                completionTokens: numberType().optional(),
                totalTokens: numberType().optional(),
            })
                .optional(),
        })
            .optional(),
    });
    objectType({
        id: stringType(),
        created: numberType().optional(),
        inputModality: arrayType(modalitySchema).min(1),
        outputModality: arrayType(modalitySchema).min(1),
        provider: stringType(),
        modelId: stringType(),
        inputPrice: numberType().min(0).optional(), // Price per million tokens in USD
        outputPrice: numberType().min(0).optional(), // Price per million tokens in USD
        inputPriceLabel: stringType().optional(),
        outputPriceLabel: stringType().optional(),
    });
    const aiOverviewMetricPointSchema = objectType({
        label: stringType(),
        value: numberType(),
    });
    const aiModelUsageSchema = objectType({
        model: stringType(),
        providers: arrayType(stringType()),
        requests: numberType(),
        promptTokens: numberType(),
        completionTokens: numberType(),
        reasoningTokens: numberType(),
        totalTokens: numberType(),
        spend: numberType(),
        byokSpend: numberType(),
    });
    objectType({
        key: objectType({
            label: stringType().optional(),
            limit: numberType().nullable(),
            limitRemaining: numberType().nullable(),
            limitReset: stringType().nullable().optional(),
            usage: numberType(),
            usageDaily: numberType(),
            usageWeekly: numberType(),
            usageMonthly: numberType(),
            isFreeTier: booleanType().optional(),
            observabilityAvailable: booleanType(),
            observabilityError: stringType().optional(),
        }),
        charts: objectType({
            spend: arrayType(aiOverviewMetricPointSchema),
            requests: arrayType(aiOverviewMetricPointSchema),
            tokens: arrayType(aiOverviewMetricPointSchema),
        }),
        // Optional for compatibility while cloud backends and dashboards roll out independently.
        modelUsage: arrayType(aiModelUsageSchema).optional(),
    });
    objectType({
        apiKey: stringType(),
        maskedKey: stringType(),
    });
    const modelGatewayCredentialStatusSchema = objectType({
        configured: booleanType(),
        maskedKey: stringType().nullable(),
    });
    objectType({
        apiKey: modelGatewayCredentialStatusSchema,
        managementKey: modelGatewayCredentialStatusSchema,
    });
    objectType({
        apiKey: stringType().trim().min(1).max(512).optional(),
        managementKey: stringType().trim().min(1).max(512).optional(),
    })
        .refine((value) => value.apiKey !== undefined || value.managementKey !== undefined, {
        message: 'At least one credential is required',
    });

    // Audit log schemas
    const auditLogSchema = objectType({
        id: stringType(),
        actor: stringType(),
        action: stringType(),
        module: stringType(),
        details: recordType(unknownType()).nullable(),
        ipAddress: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    // System log schemas
    objectType({
        id: stringType(),
        name: stringType(),
        token: stringType(),
    });
    const logSchema = objectType({
        id: stringType(),
        eventMessage: stringType(),
        timestamp: stringType(),
        body: recordType(stringType(), unknownType()),
        source: stringType().optional(),
    });
    objectType({
        source: stringType(),
        count: numberType(),
        lastActivity: stringType(),
    });
    // Build log schemas (for function deployment logs)
    const buildLogEntrySchema = objectType({
        level: stringType(),
        message: stringType(),
    });
    objectType({
        deploymentId: stringType(),
        status: enumType(['pending', 'success', 'failed']),
        logs: arrayType(buildLogEntrySchema),
        createdAt: stringType(),
    });

    objectType({
        limit: numberType().default(100),
        offset: numberType().default(0),
        actor: stringType().optional(),
        action: stringType().optional(),
        module: stringType().optional(),
        startDate: stringType().optional(),
        endDate: stringType().optional(),
    });
    objectType({
        data: arrayType(auditLogSchema),
        pagination: objectType({
            limit: numberType(),
            offset: numberType(),
            total: numberType(),
        }),
    });
    objectType({
        days: numberType().default(7),
    });
    objectType({
        totalLogs: numberType(),
        uniqueActors: numberType(),
        uniqueModules: numberType(),
        actionsByModule: recordType(numberType()),
        recentActivity: arrayType(auditLogSchema),
    });
    objectType({
        daysToKeep: numberType().default(90),
    });
    objectType({
        message: stringType(),
        deleted: numberType(),
    });
    objectType({
        logs: arrayType(logSchema),
        total: numberType(),
    });

    // Base function schema
    const functionSchema = objectType({
        id: stringType(),
        slug: stringType(),
        name: stringType(),
        description: stringType().nullable(),
        code: stringType(),
        status: enumType(['draft', 'active', 'error']),
        createdAt: stringType(),
        updatedAt: stringType(),
        deployedAt: stringType().nullable(),
    });

    objectType({
        name: stringType().min(1, 'Name is required'),
        slug: stringType()
            .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid slug format - must be alphanumeric with hyphens or underscores only')
            .optional(),
        code: stringType().min(1),
        description: stringType().optional(),
        status: enumType(['draft', 'active']).optional().default('active'),
    });
    objectType({
        name: stringType().optional(),
        code: stringType().optional(),
        description: stringType().optional(),
        status: enumType(['draft', 'active']).optional(),
    });
    objectType({
        functions: arrayType(functionSchema),
        runtime: objectType({
            status: enumType(['running', 'unavailable']),
        }),
        deploymentUrl: stringType().nullable().optional(),
    });
    const deploymentResultSchema = objectType({
        id: stringType(),
        status: enumType(['success', 'failed']),
        url: stringType().nullable(),
        buildLogs: arrayType(stringType()).optional(),
    });
    objectType({
        success: booleanType(),
        function: functionSchema,
        deployment: deploymentResultSchema.nullable().optional(),
    });

    const appRouteChangeEventSchema = objectType({
        type: literalType('APP_ROUTE_CHANGE'),
        path: stringType(),
    });
    const authSuccessEventSchema = objectType({
        type: literalType('AUTH_SUCCESS'),
    });
    const authErrorEventSchema = objectType({
        type: literalType('AUTH_ERROR'),
        message: stringType(),
    });
    const mcpConnectionStatusEventSchema = objectType({
        type: literalType('MCP_CONNECTION_STATUS'),
        connected: booleanType(),
        toolName: stringType(),
        timestamp: unionType([numberType(), stringType()]),
    });
    const showOnboardingOverlayEventSchema = objectType({
        type: literalType('SHOW_ONBOARDING_OVERLAY'),
    });
    const showSettingsOverlayEventSchema = objectType({
        type: literalType('SHOW_SETTINGS_OVERLAY'),
    });
    const onboardingSuccessSchema = objectType({
        type: literalType('ONBOARDING_SUCCESS'),
    });
    const navigateToUsageSchema = objectType({
        type: literalType('NAVIGATE_TO_USAGE'),
    });
    const showContactModalEventSchema = objectType({
        type: literalType('SHOW_CONTACT_MODAL'),
    });
    const showConnectOverlayEventSchema = objectType({
        type: literalType('SHOW_CONNECT_OVERLAY'),
    });
    const showPlanModalEventSchema = objectType({
        type: literalType('SHOW_PLAN_MODAL'),
    });
    const authorizationCodeEventSchema = objectType({
        type: literalType('AUTHORIZATION_CODE'),
        code: stringType(),
    });
    const routeChangeEventSchema = objectType({
        type: literalType('ROUTE_CHANGE'),
        path: stringType(),
    });
    // Standard cloud project metadata request/response contract.
    const requestProjectInfoEventSchema = objectType({
        type: literalType('REQUEST_PROJECT_INFO'),
    });
    const projectInfoEventSchema = objectType({
        type: literalType('PROJECT_INFO'),
        name: stringType(),
        instanceType: stringType(),
        region: stringType(),
        latestVersion: stringType().optional(),
        isBranch: booleanType().optional(),
    });
    const requestInstanceInfoEventSchema = objectType({
        type: literalType('REQUEST_INSTANCE_INFO'),
    });
    const instanceInfoEventSchema = objectType({
        type: literalType('INSTANCE_INFO'),
        currentInstanceType: stringType(),
        planName: stringType(),
        computeCredits: numberType(),
        currentOrgComputeCost: numberType(),
        instanceTypes: arrayType(objectType({
            id: stringType(),
            name: stringType(),
            cpu: stringType(),
            ram: stringType(),
            pricePerHour: numberType(),
            pricePerMonth: numberType(),
        })),
        projects: arrayType(objectType({
            name: stringType(),
            instanceType: stringType(),
            monthlyCost: numberType(),
            isCurrent: booleanType(),
            status: stringType(),
        })),
    });
    const requestInstanceTypeChangeEventSchema = objectType({
        type: literalType('REQUEST_INSTANCE_TYPE_CHANGE'),
        instanceType: stringType(),
    });
    const instanceTypeChangeResultEventSchema = objectType({
        type: literalType('INSTANCE_TYPE_CHANGE_RESULT'),
        success: booleanType(),
        instanceType: stringType().optional(),
        error: stringType().optional(),
    });
    const posthogConnectionStatusEventSchema = objectType({
        type: literalType('POSTHOG_CONNECTION_STATUS'),
        status: enumType(['connected', 'error', 'cancelled']),
        reason: stringType().optional(),
        timestamp: numberType(),
    });
    // Child -> parent: user changed their language inside the dashboard; the
    // cloud shell persists it on the account (users.preferred_locale).
    const updatePreferredLocaleEventSchema = objectType({
        type: literalType('UPDATE_PREFERRED_LOCALE'),
        // Free string (not an enum) so old/new locale lists interoperate; bounded
        // to the BCP 47 max the backend column accepts.
        locale: stringType().max(35),
    });
    const posthogConnectRequestEventSchema = objectType({
        type: literalType('POSTHOG_CONNECT_REQUEST'),
        projectId: stringType(),
        timestamp: numberType(),
    });
    discriminatedUnionType('type', [
        appRouteChangeEventSchema,
        authSuccessEventSchema,
        authErrorEventSchema,
        mcpConnectionStatusEventSchema,
        showOnboardingOverlayEventSchema,
        showSettingsOverlayEventSchema,
        onboardingSuccessSchema,
        navigateToUsageSchema,
        showContactModalEventSchema,
        showConnectOverlayEventSchema,
        showPlanModalEventSchema,
        authorizationCodeEventSchema,
        routeChangeEventSchema,
        requestProjectInfoEventSchema,
        projectInfoEventSchema,
        requestInstanceInfoEventSchema,
        instanceInfoEventSchema,
        requestInstanceTypeChangeEventSchema,
        instanceTypeChangeResultEventSchema,
        posthogConnectionStatusEventSchema,
        posthogConnectRequestEventSchema,
        updatePreferredLocaleEventSchema,
    ]);

    enumType(['db', 'storage', 'functions', 'auth', 'ai', 'realtime', 'payments'])
        .describe(`
    SDK feature categories:

    - "db" - Database operations
    - "storage" - File storage
    - "functions" - Edge functions
    - "auth" - User authentication
    - "ai" - AI features
    - "realtime" - Real-time WebSockets
    - "payments" - Stripe Checkout, Billing Portal, Razorpay Checkout, and webhooks
    `);
    enumType([
        'typescript',
        'swift',
        'kotlin',
        // 'flutter',
        'rest-api',
    ])
        .describe(`
    SDK languages:

    - "typescript" - JavaScript/TypeScript SDK
    - "swift" - Swift SDK
    - "kotlin" - Kotlin SDK
    - "rest-api" - REST API
    `);
    enumType([
        'instructions',
        'auth-sdk',
        'db-sdk',
        'storage-sdk',
        'functions-sdk',
        'ai-integration-sdk',
        'real-time',
        'deployment',
        'payments',
    ])
        .describe(`
    Documentation type:
      "instructions" (essential backend setup - use FIRST),
      "db-sdk" (database operations),
      "storage-sdk" (file storage),
      "functions-sdk" (edge functions),
      "auth-sdk" (direct SDK methods for custom auth flows),
      "ai-integration-sdk" (AI features),
      "real-time" (real-time pub/sub through WebSockets),
      "deployment" (deploy frontend applications via MCP tool),
      "payments" (Stripe Checkout, Billing Portal, Razorpay Checkout, and webhook-based fulfillment)
    `);

    const emailOrEmails = unionType([
        emailSchema,
        arrayType(emailSchema)
            .min(1, 'At least one email is required')
            .max(50, 'Maximum 50 recipients allowed'),
    ]);
    objectType({
        to: emailOrEmails,
        subject: stringType().trim().min(1, 'Subject is required').max(500, 'Subject too long'),
        html: stringType().trim().min(1, 'HTML content is required'),
        cc: emailOrEmails.optional(),
        bcc: emailOrEmails.optional(),
        from: stringType().trim().max(100, 'From name too long').optional(),
        replyTo: stringType().email('Reply-To must be a valid email').optional(),
    });
    /**
     * Response for POST /api/email/send-raw
     * Empty on success - extend with optional fields later if needed
     */
    objectType({});

    /**
     * Deployment status enum schema
     * WAITING -> UPLOADING -> (Vercel statuses: QUEUED/BUILDING/READY/ERROR/CANCELED)
     */
    const deploymentStatusSchema = enumType([
        'WAITING', // Record created, waiting for source zip upload or direct file registration/content
        'UPLOADING', // File uploads or Vercel deployment creation are in progress
        'QUEUED', // Vercel: deployment queued
        'BUILDING', // Vercel: deployment building
        'READY', // Vercel: deployment ready
        'ERROR', // Vercel: deployment failed
        'CANCELED', // Vercel: deployment canceled
    ]);
    const deploymentSchema = objectType({
        id: stringType().uuid(),
        providerDeploymentId: stringType().nullable(), // Provider's deployment ID, null until deployment starts
        provider: stringType(),
        status: deploymentStatusSchema,
        url: stringType().nullable(),
        metadata: recordType(unknownType()).nullable(),
        createdAt: stringType().datetime(),
        updatedAt: stringType().datetime(),
    });

    const projectSettingsSchema = objectType({
        buildCommand: stringType().nullable().optional(),
        outputDirectory: stringType().nullable().optional(),
        installCommand: stringType().nullable().optional(),
        devCommand: stringType().nullable().optional(),
        rootDirectory: stringType().nullable().optional(),
    });
    const envVarSchema = objectType({
        key: stringType(),
        value: stringType(),
    });
    /**
     * Relative file path used by direct deployment uploads.
     */
    const deploymentFilePathSchema = stringType()
        .min(1, 'path is required')
        .max(2048, 'path is too long')
        .refine((value) => !value.includes('\0'), 'path cannot contain null bytes')
        .refine((value) => !value.includes('\\'), 'path must use forward slashes')
        .refine((value) => !value.startsWith('/'), 'path must be relative')
        .refine((value) => value.split('/').every((part) => part !== '' && part !== '.' && part !== '..'), 'path cannot contain empty, current, or parent directory segments');
    const deploymentManifestFileEntrySchema = objectType({
        path: deploymentFilePathSchema,
        sha: stringType().regex(/^[a-f0-9]{40}$/i, 'sha must be a SHA-1 hex digest'),
        size: numberType().int().nonnegative(),
    });
    const deploymentManifestFileSchema = deploymentManifestFileEntrySchema.extend({
        fileId: stringType().uuid(),
        uploadedAt: stringType().datetime().nullable(),
    });
    /**
     * Response from creating a legacy deployment session.
     * Includes presigned upload info for source zip upload.
     */
    objectType({
        id: stringType().uuid(),
        uploadUrl: stringType().url(),
        uploadFields: recordType(stringType()),
    });
    /**
     * Request to create a direct-upload deployment with its file manifest.
     */
    objectType({
        files: arrayType(deploymentManifestFileEntrySchema).min(1),
    })
        .superRefine(({ files }, ctx) => {
        const firstSeenByPath = new Map();
        files.forEach((file, index) => {
            const existingIndex = firstSeenByPath.get(file.path);
            if (existingIndex !== undefined) {
                ctx.addIssue({
                    code: ZodIssueCode.custom,
                    message: 'duplicate file path',
                    path: ['files', index, 'path'],
                });
                return;
            }
            firstSeenByPath.set(file.path, index);
        });
    });
    /**
     * Response from creating a direct-upload deployment session.
     */
    objectType({
        id: stringType().uuid(),
        status: deploymentSchema.shape.status,
        files: arrayType(deploymentManifestFileSchema),
    });
    /**
     * Response from uploading a direct deployment file through the proxy.
     */
    deploymentManifestFileSchema.extend({
        uploadedAt: stringType().datetime(),
    });
    /**
     * Request to start a deployment after either legacy zip upload or direct file uploads.
     * Creates the actual Vercel deployment after source files are available.
     */
    objectType({
        projectSettings: projectSettingsSchema.optional(),
        envVars: arrayType(envVarSchema).optional(),
        meta: recordType(stringType()).optional(),
    });
    objectType({
        data: arrayType(deploymentSchema),
        pagination: objectType({
            limit: numberType(),
            offset: numberType(),
            total: numberType(),
        }),
    });
    // ============================================================================
    // Environment Variables Management API
    // ============================================================================
    /**
     * Environment variable schema for list response (without value for security)
     */
    const deploymentEnvVarSchema = objectType({
        id: stringType(), // Vercel env var ID (needed for delete/get)
        key: stringType(),
        type: enumType(['plain', 'encrypted', 'secret', 'sensitive', 'system']),
        updatedAt: numberType().optional(), // Unix timestamp (milliseconds)
    });
    /**
     * Environment variable schema with decrypted value (for single env var fetch)
     */
    const deploymentEnvVarWithValueSchema = objectType({
        id: stringType(),
        key: stringType(),
        value: stringType(),
        type: enumType(['plain', 'encrypted', 'secret', 'sensitive', 'system']),
        updatedAt: numberType().optional(),
    });
    /**
     * Response from listing environment variables
     */
    objectType({
        envVars: arrayType(deploymentEnvVarSchema),
    });
    /**
     * Response from getting a single environment variable with value
     */
    objectType({
        envVar: deploymentEnvVarWithValueSchema,
    });
    /**
     * Request to create or update an environment variable
     */
    const upsertEnvVarRequestSchema = objectType({
        key: stringType().trim().min(1, 'key is required'),
        value: stringType(),
    });
    /**
     * Request to create or update multiple environment variables
     */
    objectType({
        envVars: arrayType(upsertEnvVarRequestSchema).min(1),
    })
        .superRefine(({ envVars }, ctx) => {
        const firstSeenByKey = new Map();
        envVars.forEach((envVar, index) => {
            const existingIndex = firstSeenByKey.get(envVar.key);
            if (existingIndex !== undefined) {
                ctx.addIssue({
                    code: ZodIssueCode.custom,
                    message: 'duplicate environment variable key',
                    path: ['envVars', index, 'key'],
                });
                return;
            }
            firstSeenByKey.set(envVar.key, index);
        });
    });
    /**
     * Response from upserting an environment variable
     */
    objectType({
        success: literalType(true),
        message: stringType(),
    });
    /**
     * Response from upserting multiple environment variables
     */
    objectType({
        success: literalType(true),
        message: stringType(),
        count: numberType().int().positive(),
    });
    /**
     * Response from deleting an environment variable
     */
    objectType({
        success: literalType(true),
        message: stringType(),
    });
    // ============================================================================
    // Custom Slug/Domain Management API
    // ============================================================================
    /**
     * Request to update the custom slug
     */
    objectType({
        slug: stringType()
            .trim()
            .min(3, 'slug must be at least 3 characters')
            .max(63, 'slug must be at most 63 characters')
            .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, 'slug must be lowercase alphanumeric with hyphens, not starting or ending with hyphen')
            .nullable(),
    });
    /**
     * Response from updating the custom slug
     */
    objectType({
        success: booleanType(),
        slug: stringType().nullable(),
        domain: stringType().nullable(),
    });
    /**
     * Response from getting deployment metadata
     */
    objectType({
        currentDeploymentId: stringType().uuid().nullable(),
        defaultDomainUrl: stringType().nullable(),
        customDomainUrl: stringType().nullable(),
    });
    // ============================================================================
    // Custom Domain Management API (user-owned domains)
    // ============================================================================
    /**
     * Verification record returned by Vercel for a domain
     */
    const domainVerificationRecordSchema = objectType({
        type: stringType(),
        domain: stringType(),
        value: stringType(),
    });
    /**
     * A custom domain entry returned by Vercel project domain endpoints
     */
    const customDomainSchema = objectType({
        domain: stringType(),
        apexDomain: stringType(),
        verified: booleanType(),
        misconfigured: booleanType(),
        verification: arrayType(domainVerificationRecordSchema),
        cnameTarget: stringType().nullable(),
        aRecordValue: stringType().nullable(),
    });
    /**
     * Request to add a custom domain
     */
    objectType({
        domain: stringType()
            .trim()
            .min(1, 'Domain is required')
            .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i, 'Invalid domain format (e.g. myapp.com or www.myapp.com)')
            .refine((domain) => !domain.toLowerCase().endsWith('.insforge.site'), {
            message: 'Domains ending with .insforge.site are reserved by InsForge',
        }),
    });
    /**
     * Response from listing custom domains
     */
    objectType({
        domains: arrayType(customDomainSchema),
    });

    /**
     * Represents a single schedule record as stored in the database and
     * used internally within the application.
     * Properties are camelCased to align with TypeScript conventions.
     */
    const scheduleSchema = objectType({
        id: stringType().uuid(),
        name: stringType(),
        cronSchedule: stringType(),
        functionUrl: stringType().url(),
        httpMethod: enumType(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
        // Optional HTTP headers to include when invoking the scheduled function
        headers: recordType(stringType()).nullable(),
        // Body payload for the scheduled invocation. Can be a JSON object or a raw string.
        body: unionType([stringType(), recordType(unknownType())]).nullable(),
        // cron_job_id is a BIGINT in postgres, which node-pg returns as a string.
        cronJobId: stringType().nullable(),
        lastExecutedAt: stringType().datetime().nullable(),
        // Whether the cron job is currently active (has a scheduled cron job)
        isActive: booleanType().default(true),
        // Next scheduled run time in ISO format (nullable if cron expression invalid)
        nextRun: stringType().datetime().nullable(),
        createdAt: stringType().datetime(),
        updatedAt: stringType().datetime(),
    });
    const scheduleLogSchema = objectType({
        id: stringType().uuid(),
        scheduleId: stringType().uuid(),
        executedAt: stringType().datetime(),
        statusCode: numberType().int(),
        success: booleanType(),
        durationMs: numberType().int(),
        message: stringType().nullable(),
    });
    // ============================================================================
    // Config Schema
    // ============================================================================
    objectType({
        retentionDays: numberType().int().positive().nullable(),
    });

    // Accept either:
    //   - 5-field cron expression (e.g. "*/5 * * * *", "0 9 * * 1-5")
    //   - pg_cron sub-minute interval form: "1 second" through "59 seconds"
    // Interval form is restricted to seconds because anything ≥ 1 minute is
    // already expressible as a 5-field cron expression, and the two semantics
    // differ (interval drifts from last run; cron fires on minute boundaries).
    const intervalRegex = /^\s*([1-9]|[1-5]\d)\s+seconds?\s*$/i;
    const cronScheduleSchema = stringType().refine((value) => {
        if (intervalRegex.test(value)) {
            return true;
        }
        // Service only accepts 5-field cron; 6-field (with seconds prefix) is
        // explicitly rejected, so don't let it past the schema.
        const parts = value.trim().split(/\s+/);
        return parts.length === 5;
    }, {
        message: 'Invalid cron schedule. Use 5-field cron (e.g., "*/5 * * * *") or sub-minute interval form (1–59 seconds, e.g., "30 seconds").',
    });
    /**
     * Schema for creating a new schedule.
     * All fields required except headers and body.
     */
    objectType({
        name: stringType().min(3, 'Schedule name must be at least 3 characters long'),
        cronSchedule: cronScheduleSchema,
        functionUrl: stringType().url('The function URL must be a valid URL.'),
        httpMethod: enumType(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
        headers: recordType(stringType())
            .optional()
            .describe('Header values can reference secrets using ${{secrets.KEY_NAME}} syntax.'),
        body: recordType(unknownType()).optional().describe('The JSON body to send with the request.'),
    });
    /**
     * Schema for updating an existing schedule.
     * All fields optional - supports partial updates including toggling isActive.
     */
    objectType({
        name: stringType().min(3, 'Schedule name must be at least 3 characters long').optional(),
        cronSchedule: cronScheduleSchema.optional(),
        functionUrl: stringType().url('The function URL must be a valid URL.').optional(),
        httpMethod: enumType(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).optional(),
        headers: recordType(stringType())
            .optional()
            .describe('Header values can reference secrets using ${{secrets.KEY_NAME}} syntax.'),
        body: recordType(unknownType()).optional().describe('The JSON body to send with the request.'),
        isActive: booleanType().optional().describe('Enable or disable the schedule.'),
    });
    /**
     * Schema for the response when listing all schedules.
     */
    arrayType(scheduleSchema);
    /**
     * Schema for a single execution log in the response.
     */
    const executionLogResponseSchema = scheduleLogSchema;
    /**
     * Schema for the response when listing execution logs with pagination.
     */
    objectType({
        logs: arrayType(executionLogResponseSchema),
        totalCount: numberType().int().nonnegative(),
        limit: numberType().int().positive(),
        offset: numberType().int().nonnegative(),
    });
    /**
     * Schema for the response of a successful create operation.
     */
    objectType({
        id: stringType().uuid(),
        cronJobId: stringType(),
        message: stringType(),
    });
    /**
     * Schema for the response of a successful update operation.
     */
    objectType({
        id: stringType().uuid(),
        cronJobId: stringType().optional(),
        message: stringType(),
    });
    /**
     * Schema for the response of a successful delete operation.
     */
    objectType({
        message: stringType(),
    });

    const paymentEnvironmentSchema = enumType(['test', 'live']);
    const stripeEnvironmentSchema = paymentEnvironmentSchema;
    const razorpayEnvironmentSchema = paymentEnvironmentSchema;
    const stripeConnectionStatusSchema = enumType(['unconfigured', 'connected', 'error']);
    const stripeLatestSyncStatusSchema = enumType(['succeeded', 'failed']);
    const stripeConnectionSchema = objectType({
        environment: stripeEnvironmentSchema,
        status: stripeConnectionStatusSchema,
        accountId: stringType().nullable(),
        accountEmail: stringType().nullable(),
        accountLivemode: booleanType().nullable(),
        webhookEndpointId: stringType().nullable(),
        webhookEndpointUrl: stringType().nullable(),
        webhookConfiguredAt: stringType().nullable(),
        maskedKey: stringType().nullable(),
        lastSyncedAt: stringType().nullable(),
        lastSyncStatus: stripeLatestSyncStatusSchema.nullable(),
        lastSyncError: stringType().nullable(),
        lastSyncCounts: recordType(numberType()),
    });
    const paymentProviderSchema = enumType(['stripe', 'razorpay']);
    const stripeProductSchema = objectType({
        environment: stripeEnvironmentSchema,
        productId: stringType(),
        name: stringType(),
        description: stringType().nullable(),
        active: booleanType(),
        defaultPriceId: stringType().nullable(),
        metadata: recordType(stringType()),
        syncedAt: stringType(),
    });
    const stripePriceSchema = objectType({
        environment: stripeEnvironmentSchema,
        priceId: stringType(),
        productId: stringType().nullable(),
        active: booleanType(),
        currency: stringType(),
        unitAmount: numberType().nullable(),
        unitAmountDecimal: stringType().nullable(),
        type: stringType(),
        lookupKey: stringType().nullable(),
        billingScheme: stringType().nullable(),
        taxBehavior: stringType().nullable(),
        recurringInterval: stringType().nullable(),
        recurringIntervalCount: numberType().nullable(),
        metadata: recordType(stringType()),
        syncedAt: stringType(),
    });
    const paymentCustomerSchema = objectType({
        environment: paymentEnvironmentSchema,
        provider: paymentProviderSchema,
        providerCustomerId: stringType(),
        email: stringType().nullable(),
        name: stringType().nullable(),
        phone: stringType().nullable(),
        deleted: booleanType(),
        metadata: recordType(stringType()),
        providerCreatedAt: stringType().nullable(),
        syncedAt: stringType(),
    });
    const paymentCustomerListItemSchema = paymentCustomerSchema.extend({
        paymentsCount: numberType().int().nonnegative(),
        lastPaymentAt: stringType().nullable(),
        totalSpend: numberType().int().nonnegative().nullable(),
        totalSpendCurrency: stringType().nullable(),
        paymentMethodBrand: stringType().nullable(),
        paymentMethodLast4: stringType().nullable(),
        countryCode: stringType().trim().length(2).nullable(),
    });
    const billingSubjectSchema = objectType({
        type: stringType().trim().min(1).max(100),
        id: stringType().trim().min(1).max(255),
    })
        .strict();
    const checkoutModeSchema = enumType(['payment', 'subscription']);
    const checkoutSessionStatusSchema = enumType([
        'initialized',
        'open',
        'completed',
        'expired',
        'failed',
    ]);
    const checkoutSessionPaymentStatusSchema = enumType(['paid', 'unpaid', 'no_payment_required']);
    const checkoutSessionSchema = objectType({
        id: stringType(),
        environment: stripeEnvironmentSchema,
        mode: checkoutModeSchema,
        status: checkoutSessionStatusSchema,
        paymentStatus: checkoutSessionPaymentStatusSchema.nullable(),
        subjectType: stringType().nullable(),
        subjectId: stringType().nullable(),
        customerEmail: stringType().nullable(),
        checkoutSessionId: stringType().nullable(),
        customerId: stringType().nullable(),
        paymentIntentId: stringType().nullable(),
        subscriptionId: stringType().nullable(),
        url: stringType().nullable(),
        lastError: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const razorpayOrderStatusSchema = enumType([
        'initialized',
        'created',
        'attempted',
        'paid',
        'failed',
    ]);
    const razorpayOrderSchema = objectType({
        id: stringType(),
        environment: razorpayEnvironmentSchema,
        status: razorpayOrderStatusSchema,
        subjectType: stringType().nullable(),
        subjectId: stringType().nullable(),
        customerName: stringType().nullable(),
        customerEmail: stringType().nullable(),
        customerContact: stringType().nullable(),
        orderId: stringType().nullable(),
        receipt: stringType().nullable(),
        amount: numberType(),
        amountPaid: numberType().nullable(),
        amountDue: numberType().nullable(),
        currency: stringType(),
        attempts: numberType().int().nonnegative().nullable(),
        verifiedPaymentId: stringType().nullable(),
        verifiedAt: stringType().nullable(),
        notes: recordType(stringType()),
        lastError: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const customerPortalSessionStatusSchema = enumType(['initialized', 'created', 'failed']);
    const customerPortalSessionSchema = objectType({
        id: stringType(),
        environment: stripeEnvironmentSchema,
        status: customerPortalSessionStatusSchema,
        subjectType: stringType(),
        subjectId: stringType(),
        customerId: stringType().nullable(),
        returnUrl: stringType().nullable(),
        configuration: stringType().nullable(),
        url: stringType().nullable(),
        lastError: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const paymentTransactionTypeSchema = enumType([
        'one_time_payment',
        'subscription_invoice',
        'refund',
        'failed_payment',
    ]);
    const paymentTransactionStatusSchema = enumType([
        'succeeded',
        'failed',
        'pending',
        'refunded',
        'partially_refunded',
    ]);
    const paymentTransactionSchema = objectType({
        environment: paymentEnvironmentSchema,
        provider: paymentProviderSchema,
        type: paymentTransactionTypeSchema,
        status: paymentTransactionStatusSchema,
        subjectType: stringType().nullable(),
        subjectId: stringType().nullable(),
        providerCustomerId: stringType().nullable(),
        customerEmailSnapshot: stringType().nullable(),
        providerReferenceId: stringType().nullable(),
        providerReferenceType: stringType().nullable(),
        amount: numberType().nullable(),
        amountRefunded: numberType().nullable(),
        currency: stringType().nullable(),
        description: stringType().nullable(),
        paidAt: stringType().nullable(),
        failedAt: stringType().nullable(),
        refundedAt: stringType().nullable(),
        providerCreatedAt: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const stripeSubscriptionStatusSchema = enumType([
        'incomplete',
        'incomplete_expired',
        'trialing',
        'active',
        'past_due',
        'canceled',
        'unpaid',
        'paused',
    ]);
    const stripeSubscriptionItemSchema = objectType({
        environment: stripeEnvironmentSchema,
        subscriptionItemId: stringType(),
        subscriptionId: stringType(),
        productId: stringType().nullable(),
        priceId: stringType().nullable(),
        quantity: numberType().nullable(),
        metadata: recordType(stringType()),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const stripeSubscriptionSchema = objectType({
        environment: stripeEnvironmentSchema,
        subscriptionId: stringType(),
        customerId: stringType().nullable(),
        subjectType: stringType().nullable(),
        subjectId: stringType().nullable(),
        status: stripeSubscriptionStatusSchema,
        currentPeriodStart: stringType().nullable(),
        currentPeriodEnd: stringType().nullable(),
        cancelAtPeriodEnd: booleanType(),
        cancelAt: stringType().nullable(),
        canceledAt: stringType().nullable(),
        trialStart: stringType().nullable(),
        trialEnd: stringType().nullable(),
        latestInvoiceId: stringType().nullable(),
        metadata: recordType(stringType()),
        syncedAt: stringType(),
        createdAt: stringType(),
        updatedAt: stringType(),
        items: arrayType(stripeSubscriptionItemSchema),
    });
    const razorpaySubscriptionStatusSchema = enumType([
        'created',
        'authenticated',
        'active',
        'pending',
        'halted',
        'cancelled',
        'completed',
        'expired',
        'paused',
    ]);
    const razorpaySubscriptionSchema = objectType({
        environment: razorpayEnvironmentSchema,
        subscriptionId: stringType(),
        planId: stringType(),
        customerId: stringType().nullable(),
        subjectType: stringType().nullable(),
        subjectId: stringType().nullable(),
        status: razorpaySubscriptionStatusSchema,
        currentStart: stringType().nullable(),
        currentEnd: stringType().nullable(),
        endedAt: stringType().nullable(),
        quantity: numberType().nullable(),
        chargeAt: stringType().nullable(),
        startAt: stringType().nullable(),
        endAt: stringType().nullable(),
        totalCount: numberType().nullable(),
        authAttempts: numberType().nullable(),
        paidCount: numberType().nullable(),
        remainingCount: numberType().nullable(),
        shortUrl: stringType().nullable(),
        hasScheduledChanges: booleanType(),
        changeScheduledAt: stringType().nullable(),
        offerId: stringType().nullable(),
        authorizationPaymentId: stringType().nullable(),
        authorizationVerifiedAt: stringType().nullable(),
        notes: recordType(stringType()),
        providerCreatedAt: stringType().nullable(),
        syncedAt: stringType(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const stripeWebhookProcessingStatusSchema = enumType([
        'pending',
        'processed',
        'failed',
        'ignored',
    ]);
    const stripeWebhookEventSchema = objectType({
        environment: stripeEnvironmentSchema,
        eventId: stringType(),
        eventType: stringType(),
        livemode: booleanType(),
        accountId: stringType().nullable(),
        objectType: stringType().nullable(),
        objectId: stringType().nullable(),
        processingStatus: stripeWebhookProcessingStatusSchema,
        attemptCount: numberType(),
        lastError: stringType().nullable(),
        receivedAt: stringType(),
        processedAt: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });
    const razorpayConnectionStatusSchema = enumType(['unconfigured', 'connected', 'error']);
    const razorpayLatestSyncStatusSchema = enumType(['succeeded', 'failed']);
    const razorpayConnectionSchema = objectType({
        environment: razorpayEnvironmentSchema,
        status: razorpayConnectionStatusSchema,
        accountId: stringType().nullable(),
        merchantName: stringType().nullable(),
        accountLivemode: booleanType().nullable(),
        webhookEndpointId: stringType().nullable(),
        webhookEndpointUrl: stringType().nullable(),
        webhookConfiguredAt: stringType().nullable(),
        maskedKey: stringType().nullable(),
        lastSyncedAt: stringType().nullable(),
        lastSyncStatus: razorpayLatestSyncStatusSchema.nullable(),
        lastSyncError: stringType().nullable(),
        lastSyncCounts: recordType(numberType()),
    });
    const razorpayItemSchema = objectType({
        environment: razorpayEnvironmentSchema,
        itemId: stringType(),
        name: stringType(),
        description: stringType().nullable(),
        active: booleanType(),
        amount: numberType().nullable(),
        unitAmount: numberType()
            .nullable()
            .describe('Razorpay per-unit amount mirror; usually equals amount for catalog items.'),
        currency: stringType(),
        type: stringType().nullable(),
        providerCreatedAt: stringType().nullable(),
        syncedAt: stringType(),
    });
    const razorpayPlanSchema = objectType({
        environment: razorpayEnvironmentSchema,
        planId: stringType(),
        itemId: stringType(),
        period: stringType(),
        interval: numberType(),
        amount: numberType().nullable(),
        unitAmount: numberType()
            .nullable()
            .describe('Razorpay nested item per-unit amount mirror; usually equals amount.'),
        currency: stringType(),
        active: booleanType(),
        notes: recordType(stringType()),
        providerCreatedAt: stringType().nullable(),
        syncedAt: stringType(),
    });

    objectType({
        environment: unionType([stripeEnvironmentSchema, literalType('all')]).default('all'),
    });
    objectType({
        environment: unionType([razorpayEnvironmentSchema, literalType('all')]).default('all'),
    });
    objectType({
        environment: paymentEnvironmentSchema,
    })
        .strict();
    objectType({
        environment: stripeEnvironmentSchema.optional(),
    });
    objectType({
        environment: paymentEnvironmentSchema,
    })
        .strict();
    objectType({}).strict();
    objectType({}).strict();
    objectType({
        environment: stripeEnvironmentSchema,
        productId: stringType().trim().min(1, 'Stripe product id is required').optional(),
    })
        .strict();
    objectType({
        productId: stringType().trim().min(1, 'Stripe product id is required').optional(),
    })
        .strict();
    objectType({
        productId: stringType().trim().min(1, 'Stripe product id is required'),
    });
    objectType({
        priceId: stringType().trim().min(1, 'Stripe price id is required'),
    });
    objectType({
        environment: stripeEnvironmentSchema,
    });
    objectType({
        environment: razorpayEnvironmentSchema,
    })
        .strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        subscriptionId: stringType().trim().min(1, 'Razorpay subscription id is required'),
    })
        .strict();
    const stripePriceRecurringIntervalSchema = enumType(['day', 'week', 'month', 'year']);
    const stripePriceTaxBehaviorSchema = enumType(['exclusive', 'inclusive', 'unspecified']);
    const stripeIdempotencyKeySchema = stringType()
        .trim()
        .min(1, 'Idempotency key is required')
        .max(200, 'Idempotency key must be 200 characters or fewer');
    function hasNoReservedInsForgeMetadata(metadata) {
        return !Object.keys(metadata ?? {}).some((key) => key.startsWith('insforge_'));
    }
    function hasNoReservedInsForgeNotes(notes) {
        return !Object.keys(notes ?? {}).some((key) => key.startsWith('insforge_'));
    }
    const currencySchema = stringType()
        .trim()
        .length(3, 'Currency must be a three-letter ISO currency code')
        .transform((value) => value.toUpperCase());
    const razorpayCheckoutPrefillSchema = objectType({
        name: stringType().trim().min(1).max(255).nullable().optional(),
        email: stringType().trim().email().nullable().optional(),
        contact: stringType().trim().min(1).max(32).nullable().optional(),
    })
        .strict();
    const razorpayCheckoutOptionsSchema = objectType({
        key: stringType(),
        name: stringType().nullable().optional(),
        description: stringType().nullable().optional(),
        prefill: razorpayCheckoutPrefillSchema,
        callback_url: stringType().nullable().optional(),
    })
        .strict();
    const createStripeProductBodySchema = objectType({
        name: stringType().trim().min(1, 'Product name is required'),
        description: stringType().trim().max(5000).nullable().optional(),
        active: booleanType().optional(),
        metadata: recordType(stringType()).optional(),
        idempotencyKey: stripeIdempotencyKeySchema.optional(),
    })
        .strict();
    objectType({
        environment: stripeEnvironmentSchema,
        ...createStripeProductBodySchema.shape,
    })
        .strict();
    const updateStripeProductFields = {
        name: stringType().trim().min(1, 'Product name is required').optional(),
        description: stringType().trim().max(5000).nullable().optional(),
        active: booleanType().optional(),
        metadata: recordType(stringType()).optional(),
    };
    function hasAtLeastOneValue(value) {
        return Object.keys(value).length > 0;
    }
    objectType(updateStripeProductFields)
        .strict()
        .refine(hasAtLeastOneValue, {
        message: 'At least one product field is required',
    });
    objectType({
        environment: stripeEnvironmentSchema,
        ...updateStripeProductFields,
    })
        .strict()
        .refine(({ environment: _environment, ...value }) => hasAtLeastOneValue(value), {
        message: 'At least one product field is required',
    });
    const createStripePriceBodySchema = objectType({
        productId: stringType().trim().min(1, 'Stripe product id is required'),
        currency: stringType()
            .trim()
            .length(3, 'Currency must be a three-letter ISO currency code')
            .transform((value) => value.toLowerCase()),
        unitAmount: numberType().int().nonnegative(),
        lookupKey: stringType().trim().min(1).max(200).nullable().optional(),
        active: booleanType().optional(),
        recurring: objectType({
            interval: stripePriceRecurringIntervalSchema,
            intervalCount: numberType().int().positive().optional(),
        })
            .strict()
            .optional(),
        taxBehavior: stripePriceTaxBehaviorSchema.optional(),
        metadata: recordType(stringType()).optional(),
        idempotencyKey: stripeIdempotencyKeySchema.optional(),
    })
        .strict();
    objectType({
        environment: stripeEnvironmentSchema,
        ...createStripePriceBodySchema.shape,
    })
        .strict();
    const updateStripePriceFields = {
        active: booleanType().optional(),
        lookupKey: stringType().trim().min(1).max(200).nullable().optional(),
        taxBehavior: stripePriceTaxBehaviorSchema.optional(),
        metadata: recordType(stringType()).optional(),
    };
    objectType(updateStripePriceFields)
        .strict()
        .refine(hasAtLeastOneValue, {
        message: 'At least one price field is required',
    });
    objectType({
        environment: stripeEnvironmentSchema,
        ...updateStripePriceFields,
    })
        .strict()
        .refine(({ environment: _environment, ...value }) => hasAtLeastOneValue(value), {
        message: 'At least one price field is required',
    });
    objectType({
        connections: arrayType(stripeConnectionSchema),
    });
    objectType({
        products: arrayType(stripeProductSchema),
        prices: arrayType(stripePriceSchema),
    });
    objectType({
        items: arrayType(razorpayItemSchema),
        plans: arrayType(razorpayPlanSchema),
    });
    const listPaymentCustomersQuerySchema = objectType({
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict();
    objectType({
        environment: paymentEnvironmentSchema,
        ...listPaymentCustomersQuerySchema.shape,
    })
        .strict();
    objectType({
        customers: arrayType(paymentCustomerListItemSchema),
    });
    objectType({
        products: arrayType(stripeProductSchema),
    });
    objectType({
        prices: arrayType(stripePriceSchema),
    });
    objectType({
        product: stripeProductSchema,
        prices: arrayType(stripePriceSchema),
    });
    objectType({
        price: stripePriceSchema,
    });
    objectType({
        product: stripeProductSchema,
    });
    objectType({
        price: stripePriceSchema,
    });
    objectType({
        price: stripePriceSchema,
        archived: booleanType(),
    });
    objectType({
        productId: stringType(),
        deleted: booleanType(),
    });
    objectType({
        itemId: stringType().trim().min(1, 'Razorpay item id is required'),
    });
    const razorpayPlanPeriodSchema = enumType(['daily', 'weekly', 'monthly', 'yearly']);
    const createRazorpayItemFields = {
        name: stringType().trim().min(1, 'Item name is required').max(255),
        description: stringType().trim().max(2048).nullable().optional(),
        amount: numberType().int().positive(),
        currency: currencySchema,
    };
    objectType(createRazorpayItemFields).strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        ...createRazorpayItemFields,
    })
        .strict();
    const updateRazorpayItemFields = {
        name: stringType().trim().min(1, 'Item name is required').max(255).optional(),
        description: stringType().trim().max(2048).nullable().optional(),
        amount: numberType().int().positive().optional(),
        currency: currencySchema.optional(),
        active: booleanType().optional(),
    };
    objectType(updateRazorpayItemFields)
        .strict()
        .refine(hasAtLeastOneValue, {
        message: 'At least one item field is required',
    });
    objectType({
        environment: razorpayEnvironmentSchema,
        ...updateRazorpayItemFields,
    })
        .strict()
        .refine(({ environment: _environment, ...value }) => hasAtLeastOneValue(value), {
        message: 'At least one item field is required',
    });
    const createRazorpayPlanFields = {
        period: razorpayPlanPeriodSchema,
        interval: numberType().int().positive(),
        item: objectType({
            name: stringType().trim().min(1, 'Plan item name is required').max(255),
            description: stringType().trim().max(2048).nullable().optional(),
            amount: numberType().int().positive(),
            currency: currencySchema,
        })
            .strict(),
        notes: recordType(stringType()).optional(),
    };
    objectType(createRazorpayPlanFields)
        .strict()
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        environment: razorpayEnvironmentSchema,
        ...createRazorpayPlanFields,
    })
        .strict()
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        item: razorpayItemSchema,
    });
    objectType({
        plan: razorpayPlanSchema,
    });
    const createCheckoutSessionLineItemSchema = objectType({
        priceId: stringType().trim().min(1, 'Stripe price id is required'),
        quantity: numberType().int().positive().max(999).default(1),
    })
        .strict();
    const createCheckoutSessionFields = {
        mode: checkoutModeSchema,
        lineItems: arrayType(createCheckoutSessionLineItemSchema).min(1).max(100),
        successUrl: stringType().trim().url('Success URL must be a valid URL'),
        cancelUrl: stringType().trim().url('Cancel URL must be a valid URL'),
        subject: billingSubjectSchema.optional(),
        customerEmail: stringType().trim().email().nullable().optional(),
        metadata: recordType(stringType()).optional(),
        idempotencyKey: stripeIdempotencyKeySchema.optional(),
    };
    objectType(createCheckoutSessionFields)
        .strict()
        .refine((value) => value.mode !== 'subscription' || value.subject !== undefined, {
        path: ['subject'],
        message: 'Subscription checkout requires a billing subject',
    })
        .refine((value) => hasNoReservedInsForgeMetadata(value.metadata), {
        path: ['metadata'],
        message: 'Metadata keys starting with insforge_ are reserved',
    });
    objectType({
        environment: stripeEnvironmentSchema,
        ...createCheckoutSessionFields,
    })
        .strict()
        .refine((value) => value.mode !== 'subscription' || value.subject !== undefined, {
        path: ['subject'],
        message: 'Subscription checkout requires a billing subject',
    })
        .refine((value) => hasNoReservedInsForgeMetadata(value.metadata), {
        path: ['metadata'],
        message: 'Metadata keys starting with insforge_ are reserved',
    });
    objectType({
        checkoutSession: checkoutSessionSchema,
    });
    const createRazorpayOrderFields = {
        amount: numberType().int().positive(),
        currency: currencySchema,
        receipt: stringType().trim().min(1).max(40).nullable().optional(),
        description: stringType().trim().max(2048).nullable().optional(),
        subject: billingSubjectSchema.optional(),
        customerName: stringType().trim().min(1).max(255).nullable().optional(),
        customerEmail: stringType().trim().email().nullable().optional(),
        customerContact: stringType().trim().min(1).max(32).nullable().optional(),
        callbackUrl: stringType().trim().url('Callback URL must be a valid URL').nullable().optional(),
        notes: recordType(stringType()).optional(),
    };
    objectType(createRazorpayOrderFields)
        .strict()
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        environment: razorpayEnvironmentSchema,
        ...createRazorpayOrderFields,
    })
        .strict()
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        order: razorpayOrderSchema,
        checkoutOptions: razorpayCheckoutOptionsSchema.extend({
            amount: numberType().int().positive(),
            currency: stringType(),
            order_id: stringType(),
        }),
    });
    const verifyRazorpayOrderFields = {
        orderId: stringType().trim().min(1, 'Razorpay order id is required'),
        paymentId: stringType().trim().min(1, 'Razorpay payment id is required'),
        signature: stringType().trim().min(1, 'Razorpay signature is required'),
    };
    objectType(verifyRazorpayOrderFields).strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        ...verifyRazorpayOrderFields,
    })
        .strict();
    objectType({
        verified: booleanType(),
        order: razorpayOrderSchema,
    });
    const createRazorpaySubscriptionFields = {
        planId: stringType().trim().min(1, 'Razorpay plan id is required'),
        totalCount: numberType().int().positive().optional(),
        endAt: numberType().int().positive().optional(),
        quantity: numberType().int().positive().optional(),
        startAt: numberType().int().positive().optional(),
        expireBy: numberType().int().positive().optional(),
        customerNotify: booleanType().optional(),
        offerId: stringType().trim().min(1).max(255).nullable().optional(),
        description: stringType().trim().max(2048).nullable().optional(),
        subject: billingSubjectSchema,
        customerName: stringType().trim().min(1).max(255).nullable().optional(),
        customerEmail: stringType().trim().email().nullable().optional(),
        customerContact: stringType().trim().min(1).max(32).nullable().optional(),
        callbackUrl: stringType().trim().url('Callback URL must be a valid URL').nullable().optional(),
        notes: recordType(stringType()).optional(),
    };
    function hasSubscriptionEnd(value) {
        return value.totalCount !== undefined || value.endAt !== undefined;
    }
    objectType(createRazorpaySubscriptionFields)
        .strict()
        .refine(hasSubscriptionEnd, {
        message: 'Either totalCount or endAt is required',
    })
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        environment: razorpayEnvironmentSchema,
        ...createRazorpaySubscriptionFields,
    })
        .strict()
        .refine(hasSubscriptionEnd, {
        message: 'Either totalCount or endAt is required',
    })
        .refine((value) => hasNoReservedInsForgeNotes(value.notes), {
        path: ['notes'],
        message: 'Notes keys starting with insforge_ are reserved',
    });
    objectType({
        subscription: razorpaySubscriptionSchema,
        checkoutOptions: razorpayCheckoutOptionsSchema.extend({
            subscription_id: stringType(),
        }),
    });
    const verifyRazorpaySubscriptionFields = {
        subscriptionId: stringType().trim().min(1, 'Razorpay subscription id is required'),
        paymentId: stringType().trim().min(1, 'Razorpay payment id is required'),
        signature: stringType().trim().min(1, 'Razorpay signature is required'),
    };
    objectType(verifyRazorpaySubscriptionFields)
        .strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        ...verifyRazorpaySubscriptionFields,
    })
        .strict();
    objectType({
        verified: booleanType(),
        subscription: razorpaySubscriptionSchema,
    });
    const cancelRazorpaySubscriptionBodySchema = objectType({
        cancelAtCycleEnd: booleanType().default(false),
    })
        .strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        subscriptionId: stringType().trim().min(1, 'Razorpay subscription id is required'),
        ...cancelRazorpaySubscriptionBodySchema.shape,
    })
        .strict();
    objectType({
        subscription: razorpaySubscriptionSchema,
    });
    objectType({}).strict();
    objectType({
        subscription: razorpaySubscriptionSchema,
    });
    objectType({}).strict();
    objectType({
        subscription: razorpaySubscriptionSchema,
    });
    const createCustomerPortalSessionBodySchema = objectType({
        subject: billingSubjectSchema,
        returnUrl: stringType().trim().url('Return URL must be a valid URL').optional(),
        configuration: stringType().trim().min(1).max(255).optional(),
    })
        .strict();
    objectType({
        environment: stripeEnvironmentSchema,
        ...createCustomerPortalSessionBodySchema.shape,
    })
        .strict();
    objectType({
        customerPortalSession: customerPortalSessionSchema,
    });
    const subjectFilterFields = {
        subjectType: stringType().trim().min(1).max(100).optional(),
        subjectId: stringType().trim().min(1).max(255).optional(),
    };
    function hasCompleteSubjectFilter(value) {
        return (value.subjectType === undefined) === (value.subjectId === undefined);
    }
    objectType({
        ...subjectFilterFields,
        environment: paymentEnvironmentSchema,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        ...subjectFilterFields,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        ...subjectFilterFields,
        environment: stripeEnvironmentSchema,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        ...subjectFilterFields,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        ...subjectFilterFields,
        environment: razorpayEnvironmentSchema,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        ...subjectFilterFields,
        limit: coerce.number().int().min(1).max(100).default(50),
    })
        .strict()
        .refine(hasCompleteSubjectFilter, {
        message: 'subjectType and subjectId must be provided together',
    });
    objectType({
        transactions: arrayType(paymentTransactionSchema),
    });
    objectType({
        subscriptions: arrayType(stripeSubscriptionSchema),
    });
    objectType({
        subscriptions: arrayType(razorpaySubscriptionSchema),
    });
    const syncStripePaymentsSubscriptionsSummarySchema = objectType({
        environment: stripeEnvironmentSchema,
        synced: numberType().int().nonnegative(),
        unmapped: numberType().int().nonnegative(),
        deleted: numberType().int().nonnegative(),
    });
    const syncStripePaymentsEnvironmentResultSchema = objectType({
        environment: stripeEnvironmentSchema,
        connection: stripeConnectionSchema,
        subscriptions: syncStripePaymentsSubscriptionsSummarySchema.nullable(),
    });
    objectType({
        results: arrayType(syncStripePaymentsEnvironmentResultSchema),
    });
    objectType({
        connection: stripeConnectionSchema,
    });
    objectType({
        received: booleanType(),
        handled: booleanType(),
        event: stripeWebhookEventSchema.optional(),
    });
    const stripeKeyConfigSchema = objectType({
        environment: stripeEnvironmentSchema,
        value: stringType().nullable(),
    });
    const razorpayKeyConfigSchema = objectType({
        environment: razorpayEnvironmentSchema,
        keyType: enumType(['api_key', 'api_secret', 'webhook_secret']),
        value: stringType().nullable(),
    });
    objectType({
        keys: arrayType(stripeKeyConfigSchema),
    });
    objectType({
        razorpayConnections: arrayType(razorpayConnectionSchema),
    });
    objectType({
        keys: arrayType(razorpayKeyConfigSchema),
    });
    const razorpaySyncCountsSchema = objectType({
        plans: numberType().int().nonnegative(),
        items: numberType().int().nonnegative(),
        customers: numberType().int().nonnegative(),
        subscriptions: numberType().int().nonnegative(),
        invoices: numberType().int().nonnegative(),
        payments: numberType().int().nonnegative(),
    })
        .strict();
    const syncRazorpayPaymentsEnvironmentResultSchema = objectType({
        environment: razorpayEnvironmentSchema,
        status: enumType(['succeeded', 'failed']),
        connection: razorpayConnectionSchema,
        syncCounts: razorpaySyncCountsSchema,
        error: stringType().nullable(),
    })
        .strict();
    objectType({
        results: arrayType(syncRazorpayPaymentsEnvironmentResultSchema),
    });
    const upsertStripeConfigBodySchema = objectType({
        secretKey: stringType().trim().min(1, 'Stripe secret key is required'),
    })
        .strict();
    objectType({
        environment: stripeEnvironmentSchema,
        ...upsertStripeConfigBodySchema.shape,
    })
        .strict();
    const upsertRazorpayConfigBodySchema = objectType({
        keyId: stringType().trim().min(1, 'Razorpay key ID is required'),
        keySecret: stringType().trim().min(1, 'Razorpay key secret is required'),
        webhookSecret: stringType().trim().optional(),
    })
        .strict();
    objectType({
        environment: razorpayEnvironmentSchema,
        ...upsertRazorpayConfigBodySchema.shape,
    })
        .strict();
    objectType({
        connection: razorpayConnectionSchema,
        webhookUrl: stringType().trim().min(1),
        webhookSecret: stringType().trim().min(1),
    });
    objectType({
        received: booleanType(),
        handled: booleanType(),
    });

    const serviceStatusEnum = enumType([
        'creating',
        'deploying',
        'running',
        'stopped',
        'failed',
        'destroying',
    ]);
    // CPU tier accepts Fly.io's standard `<kind>-<N>x` format (e.g. shared-1x,
    // performance-8x). No hardcoded allow-list — Fly.io is the source of truth
    // for which sizes exist, so adding `performance-32x` (if/when Fly offers it)
    // needs zero schema changes here.
    const cpuTierRegex = /^(shared|performance)-[1-9]\d*x$/;
    const cpuTierEnum = stringType()
        .regex(cpuTierRegex, 'cpu must match `<shared|performance>-<N>x`, e.g. shared-2x or performance-8x');
    const serviceSchema = objectType({
        id: stringType().uuid(),
        projectId: stringType(),
        name: stringType(),
        imageUrl: stringType(),
        port: numberType(),
        cpu: cpuTierEnum,
        memory: numberType(),
        region: stringType(),
        // Required on the response shape (every persisted row has a value — the
        // migration backfills `'http'` for pre-INS-271 rows). Defaults are only
        // optional on the *input* schemas.
        protocol: enumType(['http', 'tcp']),
        // Required on the response shape (the migration backfills `true` for
        // pre-existing rows). true = Fly stops the machine when idle and
        // cold-starts it on the next request (the default); false = always-on.
        scaleToZero: booleanType(),
        flyAppId: stringType().nullable(),
        flyMachineId: stringType().nullable(),
        status: serviceStatusEnum,
        endpointUrl: stringType().nullable(),
        createdAt: stringType(),
        updatedAt: stringType(),
    });

    const envVarKeyRegex = /^[A-Z_][A-Z0-9_]*$/;
    objectType({
        name: stringType()
            .min(1)
            .max(63)
            .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, {
            message: 'Name must be DNS-safe: lowercase letters, numbers, and dashes only, must start with a letter or number',
        }),
        /**
         * Image URL — image-mode (any registry) or source-mode (digest-pinned
         * registry.fly.io ref produced by the CLI's `flyctl deploy --build-only --push`).
         * The CLI is responsible for building/pushing in source mode; the cloud
         * just launches a machine pointing at the resulting image.
         *
         * Required for createService (image-mode immediate launch).
         * Omit for prepareForDeploy / source-mode (the route's own validation handles it).
         */
        imageUrl: stringType().min(1).optional(),
        port: numberType().min(1).max(65535),
        cpu: cpuTierEnum.default('shared-1x'),
        memory: coerce
            .number()
            .refine((v) => [256, 512, 1024, 2048, 4096, 8192].includes(v), {
            message: 'Memory must be one of: 256, 512, 1024, 2048, 4096, 8192',
        })
            .default(512),
        envVars: recordType(stringType().regex(envVarKeyRegex, { message: 'Env var keys must match [A-Z_][A-Z0-9_]*' }), stringType().max(4096))
            .optional(),
        region: stringType().default('iad'),
        /**
         * Edge protocol. `'http'` (default) is the existing behaviour — Fly terminates
         * TLS at its anycast edge and proxies HTTP/1.1 + HTTP/2 to the container on
         * the container's port. `'tcp'` is for raw TCP services (Redis, the Postgres
         * wire protocol, custom binary protocols) — Fly exposes the container's port
         * directly with empty L7 handlers so bytes flow end-to-end without HTTP
         * inspection. Optional and back-compat: omitting the field is identical to
         * sending `'http'` at every fallback site downstream.
         */
        protocol: enumType(['http', 'tcp']).optional(),
        /**
         * Scale-to-zero. `true` (default) is the existing behaviour — Fly stops the
         * machine when idle and cold-starts it on the next request. `false` keeps
         * the machine running 24/7 (Fly autostop 'off', one machine always warm)
         * for services that can't tolerate cold-start latency. Optional and
         * back-compat: omitting the field is identical to sending `true`.
         */
        scaleToZero: booleanType().optional(),
    });
    objectType({
        /**
         * New image URL — image-mode (any registry) or source-mode digest-pinned
         * registry.fly.io ref. For non-image updates (port-only, env-only) omit.
         */
        imageUrl: stringType().min(1).optional(),
        port: numberType().min(1).max(65535).optional(),
        cpu: cpuTierEnum.optional(),
        memory: coerce
            .number()
            .refine((v) => [256, 512, 1024, 2048, 4096, 8192].includes(v), {
            message: 'Memory must be one of: 256, 512, 1024, 2048, 4096, 8192',
        })
            .optional(),
        /**
         * Wholesale replacement of the env var map. Sending {} clears all env
         * vars. For partial edits (rotate one secret without restating the
         * other six), use envVarsPatch instead.
         */
        envVars: recordType(stringType().regex(envVarKeyRegex, { message: 'Env var keys must match [A-Z_][A-Z0-9_]*' }), stringType().max(4096))
            .optional(),
        /**
         * Partial env edit. `set` upserts keys, `unset` removes them. The server
         * decrypts the existing env_vars blob, applies the patch, and re-encrypts.
         * Mutually exclusive with `envVars` (the wholesale path) — sending both
         * is rejected, since the intent would be ambiguous.
         */
        envVarsPatch: objectType({
            set: recordType(stringType().regex(envVarKeyRegex, {
                message: 'Env var keys must match [A-Z_][A-Z0-9_]*',
            }), stringType().max(4096))
                .optional(),
            unset: arrayType(stringType().regex(envVarKeyRegex, {
                message: 'Env var keys must match [A-Z_][A-Z0-9_]*',
            }))
                .optional(),
        })
            .refine((p) => (p.set && Object.keys(p.set).length > 0) || (p.unset && p.unset.length > 0), {
            message: 'envVarsPatch must specify at least one key in set or unset',
        })
            .optional(),
        region: stringType().optional(),
        /**
         * Edge protocol — same semantics as createServiceSchema.protocol. Optional
         * on update; omitting it leaves the existing service's protocol in place.
         */
        protocol: enumType(['http', 'tcp']).optional(),
        /**
         * Scale-to-zero — same semantics as createServiceSchema.scaleToZero.
         * Optional on update; omitting it leaves the existing setting in place.
         */
        scaleToZero: booleanType().optional(),
    })
        .refine((data) => !(data.envVars !== undefined && data.envVarsPatch !== undefined), {
        message: 'envVars and envVarsPatch are mutually exclusive — pick one (envVars replaces wholesale, envVarsPatch merges)',
        path: ['envVarsPatch'],
    });
    objectType({
        services: arrayType(serviceSchema),
    });
    // A single container stdout/stderr line, as surfaced from Fly's logs API.
    // `timestamp` is normalized to epoch milliseconds by the backend provider.
    const computeLogLineSchema = objectType({
        timestamp: numberType(),
        message: stringType(),
        instance: stringType().optional(),
        region: stringType().optional(),
    });
    // Response for GET /compute/services/:id/logs. `nextToken` is an opaque cursor
    // (Fly's nanosecond `next_token`) to poll forward for live tailing; null when
    // there is nothing further to page.
    objectType({
        lines: arrayType(computeLogLineSchema),
        nextToken: stringType().nullable(),
    });

    const posthogConnectionStatusSchema = enumType(['active', 'degraded', 'revoked']);
    const posthogConnectionSchema = objectType({
        posthogProjectId: stringType(),
        organizationName: stringType().nullable(),
        projectName: stringType(),
        region: enumType(['US', 'EU']),
        host: stringType().url(),
        apiKey: stringType(),
        status: posthogConnectionStatusSchema,
        createdAt: stringType(),
    });
    const posthogDashboardSchema = objectType({
        id: numberType(),
        name: stringType(),
        description: stringType().optional(),
        pinned: booleanType().optional(),
        lastModifiedAt: stringType().optional(),
        url: stringType().url(),
    });
    objectType({
        dashboards: arrayType(posthogDashboardSchema),
        count: numberType(),
    });
    objectType({
        todayEvents: numberType(),
        dau24h: numberType(),
        totalEvents7d: numberType(),
        topEvents: arrayType(objectType({ event: stringType(), count: numberType() })),
    });
    const posthogEventRecordSchema = objectType({
        id: stringType(),
        event: stringType(),
        distinctId: stringType(),
        timestamp: stringType(),
    });
    objectType({
        events: arrayType(posthogEventRecordSchema),
        next: stringType().nullable(),
    });
    // v2.5 dashboard ----------------------------------------------------------
    enumType(['24h', '7d', '30d', '3m']);
    enumType(['Page', 'Country', 'DeviceType']);
    enumType(['visitors', 'views', 'bounce_rate']);
    const posthogWebOverviewItemSchema = objectType({
        key: stringType(),
        value: numberType().nullable(),
        previous: numberType().nullable(),
        changeFromPreviousPct: numberType().nullable(),
        isIncreaseBad: booleanType().nullable().optional(),
    });
    objectType({
        items: arrayType(posthogWebOverviewItemSchema),
    });
    const posthogWebStatsRowSchema = objectType({
        breakdownValue: stringType().nullable(),
        visitors: numberType(),
        views: numberType(),
        uiFillFraction: numberType(),
    });
    objectType({
        rows: arrayType(posthogWebStatsRowSchema),
    });
    const posthogTrendPointSchema = objectType({
        date: stringType(),
        count: numberType(),
    });
    objectType({
        series: arrayType(posthogTrendPointSchema),
    });
    const posthogRetentionRowSchema = objectType({
        date: stringType(),
        label: stringType(),
        values: arrayType(objectType({ count: numberType().nullable() })),
    });
    objectType({
        rows: arrayType(posthogRetentionRowSchema),
    });
    const posthogRecordingItemSchema = objectType({
        id: stringType(),
        distinctId: stringType(),
        durationSeconds: numberType(),
        startTime: stringType(),
        endTime: stringType(),
        startUrl: stringType().nullable(),
        clickCount: numberType(),
        consoleErrorCount: numberType(),
    });
    objectType({
        items: arrayType(posthogRecordingItemSchema),
    });
    // `z.string().url()` only checks syntactic validity. We render this URL inside
    // an iframe with `allow-same-origin`, so restrict the origin to PostHog hosts.
    // Regex (vs `new URL`) because shared-schemas builds without DOM lib globals.
    const posthogUrlPattern = /^https:\/\/([a-z0-9-]+\.)*posthog\.com(?::\d+)?(\/|$)/i;
    objectType({
        embedUrl: stringType()
            .url()
            .refine((u) => posthogUrlPattern.test(u), {
            message: 'embedUrl must be an https://*.posthog.com URL',
        }),
    });

    // Connection management request/response schemas
    objectType({
        apiKey: stringType().min(1, 'API key is required'),
        region: enumType(['US', 'EU']),
        host: stringType().url().optional(),
    });
    posthogConnectionSchema.extend({
        message: stringType(),
    });
    objectType({
        status: posthogConnectionStatusSchema,
    });
    objectType({
        message: stringType(),
    });

    // Kinds of durable agent memory.
    const memoryKindSchema = enumType(['fact', 'decision', 'preference', 'reference']);
    // POST /api/memory/remember
    // Either store a single explicit memory ({ title, content }) or extract many
    // durable memories from a raw task transcript ({ transcript }).
    objectType({
        scope: stringType().min(1).default('default'),
        source: stringType().optional(),
        // explicit single-memory form
        kind: memoryKindSchema.optional(),
        title: stringType().min(1).max(2000).optional(),
        content: stringType().min(1).max(20000).optional(),
        // transcript form — capped to bound extraction LLM cost on huge inputs
        transcript: stringType().min(1).max(50000).optional(),
    })
        .refine((v) => Boolean(v.transcript) || Boolean(v.title && v.content), {
        message: 'Provide either { transcript } or { title, content }',
    });
    const reconcileActionSchema = enumType(['ADD', 'UPDATE', 'NOOP']);
    const rememberResultSchema = objectType({
        action: reconcileActionSchema,
        id: stringType().uuid().optional(),
        title: stringType(),
    });
    objectType({
        results: arrayType(rememberResultSchema),
    });
    // POST /api/memory/recall
    objectType({
        scope: stringType().min(1).default('default'),
        // capped — the query is embedded, so an unbounded string burns embedding tokens
        query: stringType().min(1).max(4000),
        limit: numberType().int().positive().max(50).default(5),
        threshold: numberType().min(0).max(1).optional(),
    });
    const recalledMemorySchema = objectType({
        id: stringType().uuid(),
        kind: memoryKindSchema,
        title: stringType(),
        content: stringType(),
        similarity: numberType(),
        updated_at: stringType(),
    });
    objectType({
        memories: arrayType(recalledMemorySchema),
    });
    // POST /api/memory/index — cheap title-only listing (the always-load tier)
    objectType({
        scope: stringType().min(1).default('default'),
    });
    const memoryIndexEntrySchema = objectType({
        id: stringType().uuid(),
        kind: memoryKindSchema,
        title: stringType(),
        updated_at: stringType(),
    });
    objectType({
        entries: arrayType(memoryIndexEntrySchema),
    });

    // Canonical error codes shared across backend, SDK, CLI, MCP, and tooling.
    // Keep the public string values stable.
    const authErrorCodes = [
        'AUTH_INVALID_EMAIL',
        'AUTH_WEAK_PASSWORD',
        'AUTH_INVALID_CREDENTIALS',
        'AUTH_INVALID_API_KEY',
        'AUTH_EMAIL_EXISTS',
        'AUTH_USER_NOT_FOUND',
        'AUTH_OAUTH_CONFIG_ALREADY_EXISTS',
        'AUTH_OAUTH_CONFIG_ERROR',
        'AUTH_OAUTH_CONFIG_NOT_FOUND',
        'AUTH_UNSUPPORTED_PROVIDER',
        'AUTH_TOKEN_EXPIRED',
        'AUTH_UNAUTHORIZED',
        'AUTH_NEED_VERIFICATION',
        'AUTH_SIGNUP_DISABLED',
        'AUTH_VERIFICATION_EMAIL_DELIVERY_FAILED',
    ];
    const databaseErrorCodes = [
        'DATABASE_INVALID_PARAMETER',
        'DATABASE_VALIDATION_ERROR',
        'DATABASE_CONSTRAINT_VIOLATION',
        'DATABASE_NOT_FOUND',
        'DATABASE_DUPLICATE',
        'DATABASE_MIGRATION_ALREADY_EXISTS',
        'DATABASE_PERMISSION_DENIED',
        'DATABASE_INTERNAL_ERROR',
        'DATABASE_FORBIDDEN',
    ];
    const storageErrorCodes = [
        'STORAGE_ALREADY_EXISTS',
        'STORAGE_INVALID_PARAMETER',
        'STORAGE_INVALID_FILE_TYPE',
        'STORAGE_INSUFFICIENT_QUOTA',
        'STORAGE_NOT_FOUND',
        'STORAGE_PERMISSION_DENIED',
        'S3_ACCESS_KEY_LIMIT_EXCEEDED',
        'S3_ACCESS_KEY_NOT_FOUND',
        'S3_PROTOCOL_UNAVAILABLE',
    ];
    const realtimeErrorCodes = [
        'REALTIME_CHANNEL_NOT_FOUND',
        'REALTIME_CONNECTION_FAILED',
        'REALTIME_INVALID_CHANNEL_REQUEST',
        'REALTIME_INVALID_CHANNEL_PATTERN',
        'REALTIME_INVALID_EVENT',
        'REALTIME_NOT_SUBSCRIBED',
        'REALTIME_UNAUTHORIZED',
    ];
    const aiErrorCodes = ['AI_INVALID_API_KEY', 'AI_INVALID_MODEL', 'AI_UPSTREAM_UNAVAILABLE'];
    const analyticsErrorCodes = ['ANALYTICS_NOT_CONNECTED', 'ANALYTICS_UNAVAILABLE'];
    const logsErrorCodes = ['LOGS_AWS_NOT_CONFIGURED', 'LOG_NOT_FOUND'];
    const computeErrorCodes = [
        'COMPUTE_CLOUD_UNAVAILABLE',
        'COMPUTE_NOT_CONFIGURED',
        'COMPUTE_PROVIDER_ERROR',
        'COMPUTE_SERVICE_NOT_FOUND',
        'COMPUTE_MACHINE_NOT_FOUND',
        'COMPUTE_SERVICE_NOT_CONFIGURED',
        'COMPUTE_SERVICE_DEPLOY_FAILED',
        'COMPUTE_SERVICE_ALREADY_EXISTS',
        'COMPUTE_SERVICE_START_FAILED',
        'COMPUTE_SERVICE_STOP_FAILED',
        'COMPUTE_SERVICE_DELETE_FAILED',
        'COMPUTE_REGION_CHANGE_NOT_SUPPORTED',
        'COMPUTE_QUOTA_EXCEEDED',
    ];
    const billingErrorCodes = ['BILLING_INSUFFICIENT_BALANCE'];
    const emailErrorCodes = [
        'EMAIL_PROVIDER_NOT_CONFIGURED',
        'EMAIL_SMTP_CONNECTION_FAILED',
        'EMAIL_SMTP_SEND_FAILED',
        'EMAIL_TEMPLATE_NOT_FOUND',
    ];
    const deploymentErrorCodes = [
        'DEPLOYMENT_ALREADY_EXISTS',
        'DEPLOYMENT_INVALID_FILE',
        'DEPLOYMENT_NOT_FOUND',
        'DEPLOYMENT_UPLOAD_CANCELED',
        'DOMAIN_ALREADY_EXISTS',
        'DOMAIN_INVALID',
        'DOMAIN_NOT_FOUND',
        'ENVIRONMENT_VARIABLE_NOT_FOUND',
    ];
    const docsErrorCodes = ['DOCS_NOT_FOUND'];
    const functionErrorCodes = [
        'FUNCTION_ALREADY_EXISTS',
        'FUNCTION_DEPLOYMENT_NOT_FOUND',
        'FUNCTION_NOT_FOUND',
    ];
    const scheduleErrorCodes = ['SCHEDULE_INVALID_CRON', 'SCHEDULE_NOT_FOUND'];
    const paymentErrorCodes = [
        'PAYMENT_CHECKOUT_ALREADY_EXISTS',
        'PAYMENT_CONFIG_INVALID',
        'PAYMENT_CONFIG_NOT_FOUND',
        'PAYMENT_NOT_FOUND',
        'PAYMENT_METHOD_DECLINED',
        'PAYMENT_PRICE_NOT_FOUND',
        'PAYMENT_PRODUCT_NOT_FOUND',
    ];
    const secretErrorCodes = ['SECRET_ALREADY_EXISTS', 'SECRET_NOT_FOUND'];
    const generalErrorCodes = [
        'MISSING_FIELD',
        'ALREADY_EXISTS',
        'INVALID_INPUT',
        'NOT_FOUND',
        'UNKNOWN_ERROR',
        'INTERNAL_ERROR',
        'TOO_MANY_REQUESTS',
        'FORBIDDEN',
        'RATE_LIMITED',
        'NOT_IMPLEMENTED',
        'UPSTREAM_FAILURE',
    ];
    const errorCodeValues = [
        ...authErrorCodes,
        ...databaseErrorCodes,
        ...storageErrorCodes,
        ...realtimeErrorCodes,
        ...aiErrorCodes,
        ...analyticsErrorCodes,
        ...logsErrorCodes,
        ...computeErrorCodes,
        ...billingErrorCodes,
        ...emailErrorCodes,
        ...deploymentErrorCodes,
        ...docsErrorCodes,
        ...functionErrorCodes,
        ...scheduleErrorCodes,
        ...paymentErrorCodes,
        ...secretErrorCodes,
        ...generalErrorCodes,
    ];
    const errorCodeSchema = enumType(errorCodeValues);
    const ERROR_CODES = errorCodeSchema.enum;

    function getDefaultExportFromCjs (x) {
    	return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, 'default') ? x['default'] : x;
    }

    function getAugmentedNamespace(n) {
      if (Object.prototype.hasOwnProperty.call(n, '__esModule')) return n;
      var f = n.default;
    	if (typeof f == "function") {
    		var a = function a () {
    			var isInstance = false;
          try {
            isInstance = this instanceof a;
          } catch (e) {}
    			if (isInstance) {
            return Reflect.construct(f, arguments, this.constructor);
    			}
    			return f.apply(this, arguments);
    		};
    		a.prototype = f.prototype;
      } else a = {};
      Object.defineProperty(a, '__esModule', {value: true});
    	Object.keys(n).forEach(function (k) {
    		var d = Object.getOwnPropertyDescriptor(n, k);
    		Object.defineProperty(a, k, d.get ? d : {
    			enumerable: true,
    			get: function () {
    				return n[k];
    			}
    		});
    	});
    	return a;
    }

    var cjs = {};

    var PostgrestClient$1 = {};

    var PostgrestQueryBuilder$1 = {};

    var PostgrestFilterBuilder$1 = {};

    var PostgrestTransformBuilder$1 = {};

    var PostgrestBuilder$1 = {};

    // ref: https://github.com/tc39/proposal-global
    var getGlobal = function() {
        // the only reliable means to get the global object is
        // `Function('return this')()`
        // However, this causes CSP violations in Chrome apps.
        if (typeof self !== 'undefined') { return self; }
        if (typeof window !== 'undefined') { return window; }
        if (typeof global !== 'undefined') { return global; }
        throw new Error('unable to locate global object');
    };

    var globalObject = getGlobal();

    const fetch$1 = globalObject.fetch;

    var browser = globalObject.fetch.bind(globalObject);

    const Headers$1 = globalObject.Headers;
    const Request$2 = globalObject.Request;
    const Response$1 = globalObject.Response;

    var browser$1 = /*#__PURE__*/Object.freeze({
        __proto__: null,
        Headers: Headers$1,
        Request: Request$2,
        Response: Response$1,
        default: browser,
        fetch: fetch$1
    });

    var require$$0 = /*@__PURE__*/getAugmentedNamespace(browser$1);

    var PostgrestError$1 = {};

    var hasRequiredPostgrestError;

    function requirePostgrestError () {
    	if (hasRequiredPostgrestError) return PostgrestError$1;
    	hasRequiredPostgrestError = 1;
    	Object.defineProperty(PostgrestError$1, "__esModule", { value: true });
    	/**
    	 * Error format
    	 *
    	 * {@link https://postgrest.org/en/stable/api.html?highlight=options#errors-and-http-status-codes}
    	 */
    	class PostgrestError extends Error {
    	    constructor(context) {
    	        super(context.message);
    	        this.name = 'PostgrestError';
    	        this.details = context.details;
    	        this.hint = context.hint;
    	        this.code = context.code;
    	    }
    	}
    	PostgrestError$1.default = PostgrestError;
    	
    	return PostgrestError$1;
    }

    var hasRequiredPostgrestBuilder;

    function requirePostgrestBuilder () {
    	if (hasRequiredPostgrestBuilder) return PostgrestBuilder$1;
    	hasRequiredPostgrestBuilder = 1;
    	var __importDefault = (PostgrestBuilder$1 && PostgrestBuilder$1.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(PostgrestBuilder$1, "__esModule", { value: true });
    	// @ts-ignore
    	const node_fetch_1 = __importDefault(require$$0);
    	const PostgrestError_1 = __importDefault(requirePostgrestError());
    	class PostgrestBuilder {
    	    constructor(builder) {
    	        var _a, _b;
    	        this.shouldThrowOnError = false;
    	        this.method = builder.method;
    	        this.url = builder.url;
    	        this.headers = new Headers(builder.headers);
    	        this.schema = builder.schema;
    	        this.body = builder.body;
    	        this.shouldThrowOnError = (_a = builder.shouldThrowOnError) !== null && _a !== void 0 ? _a : false;
    	        this.signal = builder.signal;
    	        this.isMaybeSingle = (_b = builder.isMaybeSingle) !== null && _b !== void 0 ? _b : false;
    	        if (builder.fetch) {
    	            this.fetch = builder.fetch;
    	        }
    	        else if (typeof fetch === 'undefined') {
    	            this.fetch = node_fetch_1.default;
    	        }
    	        else {
    	            this.fetch = fetch;
    	        }
    	    }
    	    /**
    	     * If there's an error with the query, throwOnError will reject the promise by
    	     * throwing the error instead of returning it as part of a successful response.
    	     *
    	     * {@link https://github.com/supabase/supabase-js/issues/92}
    	     */
    	    throwOnError() {
    	        this.shouldThrowOnError = true;
    	        return this;
    	    }
    	    /**
    	     * Set an HTTP header for the request.
    	     */
    	    setHeader(name, value) {
    	        this.headers = new Headers(this.headers);
    	        this.headers.set(name, value);
    	        return this;
    	    }
    	    then(onfulfilled, onrejected) {
    	        // https://postgrest.org/en/stable/api.html#switching-schemas
    	        if (this.schema === undefined) ;
    	        else if (['GET', 'HEAD'].includes(this.method)) {
    	            this.headers.set('Accept-Profile', this.schema);
    	        }
    	        else {
    	            this.headers.set('Content-Profile', this.schema);
    	        }
    	        if (this.method !== 'GET' && this.method !== 'HEAD') {
    	            this.headers.set('Content-Type', 'application/json');
    	        }
    	        // NOTE: Invoke w/o `this` to avoid illegal invocation error.
    	        // https://github.com/supabase/postgrest-js/pull/247
    	        const _fetch = this.fetch;
    	        let res = _fetch(this.url.toString(), {
    	            method: this.method,
    	            headers: this.headers,
    	            body: JSON.stringify(this.body),
    	            signal: this.signal,
    	        }).then(async (res) => {
    	            var _a, _b, _c, _d;
    	            let error = null;
    	            let data = null;
    	            let count = null;
    	            let status = res.status;
    	            let statusText = res.statusText;
    	            if (res.ok) {
    	                if (this.method !== 'HEAD') {
    	                    const body = await res.text();
    	                    if (body === '') ;
    	                    else if (this.headers.get('Accept') === 'text/csv') {
    	                        data = body;
    	                    }
    	                    else if (this.headers.get('Accept') &&
    	                        ((_a = this.headers.get('Accept')) === null || _a === void 0 ? void 0 : _a.includes('application/vnd.pgrst.plan+text'))) {
    	                        data = body;
    	                    }
    	                    else {
    	                        data = JSON.parse(body);
    	                    }
    	                }
    	                const countHeader = (_b = this.headers.get('Prefer')) === null || _b === void 0 ? void 0 : _b.match(/count=(exact|planned|estimated)/);
    	                const contentRange = (_c = res.headers.get('content-range')) === null || _c === void 0 ? void 0 : _c.split('/');
    	                if (countHeader && contentRange && contentRange.length > 1) {
    	                    count = parseInt(contentRange[1]);
    	                }
    	                // Temporary partial fix for https://github.com/supabase/postgrest-js/issues/361
    	                // Issue persists e.g. for `.insert([...]).select().maybeSingle()`
    	                if (this.isMaybeSingle && this.method === 'GET' && Array.isArray(data)) {
    	                    if (data.length > 1) {
    	                        error = {
    	                            // https://github.com/PostgREST/postgrest/blob/a867d79c42419af16c18c3fb019eba8df992626f/src/PostgREST/Error.hs#L553
    	                            code: 'PGRST116',
    	                            details: `Results contain ${data.length} rows, application/vnd.pgrst.object+json requires 1 row`,
    	                            hint: null,
    	                            message: 'JSON object requested, multiple (or no) rows returned',
    	                        };
    	                        data = null;
    	                        count = null;
    	                        status = 406;
    	                        statusText = 'Not Acceptable';
    	                    }
    	                    else if (data.length === 1) {
    	                        data = data[0];
    	                    }
    	                    else {
    	                        data = null;
    	                    }
    	                }
    	            }
    	            else {
    	                const body = await res.text();
    	                try {
    	                    error = JSON.parse(body);
    	                    // Workaround for https://github.com/supabase/postgrest-js/issues/295
    	                    if (Array.isArray(error) && res.status === 404) {
    	                        data = [];
    	                        error = null;
    	                        status = 200;
    	                        statusText = 'OK';
    	                    }
    	                }
    	                catch (_e) {
    	                    // Workaround for https://github.com/supabase/postgrest-js/issues/295
    	                    if (res.status === 404 && body === '') {
    	                        status = 204;
    	                        statusText = 'No Content';
    	                    }
    	                    else {
    	                        error = {
    	                            message: body,
    	                        };
    	                    }
    	                }
    	                if (error && this.isMaybeSingle && ((_d = error === null || error === void 0 ? void 0 : error.details) === null || _d === void 0 ? void 0 : _d.includes('0 rows'))) {
    	                    error = null;
    	                    status = 200;
    	                    statusText = 'OK';
    	                }
    	                if (error && this.shouldThrowOnError) {
    	                    throw new PostgrestError_1.default(error);
    	                }
    	            }
    	            const postgrestResponse = {
    	                error,
    	                data,
    	                count,
    	                status,
    	                statusText,
    	            };
    	            return postgrestResponse;
    	        });
    	        if (!this.shouldThrowOnError) {
    	            res = res.catch((fetchError) => {
    	                var _a, _b, _c;
    	                return ({
    	                    error: {
    	                        message: `${(_a = fetchError === null || fetchError === void 0 ? void 0 : fetchError.name) !== null && _a !== void 0 ? _a : 'FetchError'}: ${fetchError === null || fetchError === void 0 ? void 0 : fetchError.message}`,
    	                        details: `${(_b = fetchError === null || fetchError === void 0 ? void 0 : fetchError.stack) !== null && _b !== void 0 ? _b : ''}`,
    	                        hint: '',
    	                        code: `${(_c = fetchError === null || fetchError === void 0 ? void 0 : fetchError.code) !== null && _c !== void 0 ? _c : ''}`,
    	                    },
    	                    data: null,
    	                    count: null,
    	                    status: 0,
    	                    statusText: '',
    	                });
    	            });
    	        }
    	        return res.then(onfulfilled, onrejected);
    	    }
    	    /**
    	     * Override the type of the returned `data`.
    	     *
    	     * @typeParam NewResult - The new result type to override with
    	     * @deprecated Use overrideTypes<yourType, { merge: false }>() method at the end of your call chain instead
    	     */
    	    returns() {
    	        /* istanbul ignore next */
    	        return this;
    	    }
    	    /**
    	     * Override the type of the returned `data` field in the response.
    	     *
    	     * @typeParam NewResult - The new type to cast the response data to
    	     * @typeParam Options - Optional type configuration (defaults to { merge: true })
    	     * @typeParam Options.merge - When true, merges the new type with existing return type. When false, replaces the existing types entirely (defaults to true)
    	     * @example
    	     * ```typescript
    	     * // Merge with existing types (default behavior)
    	     * const query = supabase
    	     *   .from('users')
    	     *   .select()
    	     *   .overrideTypes<{ custom_field: string }>()
    	     *
    	     * // Replace existing types completely
    	     * const replaceQuery = supabase
    	     *   .from('users')
    	     *   .select()
    	     *   .overrideTypes<{ id: number; name: string }, { merge: false }>()
    	     * ```
    	     * @returns A PostgrestBuilder instance with the new type
    	     */
    	    overrideTypes() {
    	        return this;
    	    }
    	}
    	PostgrestBuilder$1.default = PostgrestBuilder;
    	
    	return PostgrestBuilder$1;
    }

    var hasRequiredPostgrestTransformBuilder;

    function requirePostgrestTransformBuilder () {
    	if (hasRequiredPostgrestTransformBuilder) return PostgrestTransformBuilder$1;
    	hasRequiredPostgrestTransformBuilder = 1;
    	var __importDefault = (PostgrestTransformBuilder$1 && PostgrestTransformBuilder$1.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(PostgrestTransformBuilder$1, "__esModule", { value: true });
    	const PostgrestBuilder_1 = __importDefault(requirePostgrestBuilder());
    	class PostgrestTransformBuilder extends PostgrestBuilder_1.default {
    	    /**
    	     * Perform a SELECT on the query result.
    	     *
    	     * By default, `.insert()`, `.update()`, `.upsert()`, and `.delete()` do not
    	     * return modified rows. By calling this method, modified rows are returned in
    	     * `data`.
    	     *
    	     * @param columns - The columns to retrieve, separated by commas
    	     */
    	    select(columns) {
    	        // Remove whitespaces except when quoted
    	        let quoted = false;
    	        const cleanedColumns = (columns !== null && columns !== void 0 ? columns : '*')
    	            .split('')
    	            .map((c) => {
    	            if (/\s/.test(c) && !quoted) {
    	                return '';
    	            }
    	            if (c === '"') {
    	                quoted = !quoted;
    	            }
    	            return c;
    	        })
    	            .join('');
    	        this.url.searchParams.set('select', cleanedColumns);
    	        this.headers.append('Prefer', 'return=representation');
    	        return this;
    	    }
    	    /**
    	     * Order the query result by `column`.
    	     *
    	     * You can call this method multiple times to order by multiple columns.
    	     *
    	     * You can order referenced tables, but it only affects the ordering of the
    	     * parent table if you use `!inner` in the query.
    	     *
    	     * @param column - The column to order by
    	     * @param options - Named parameters
    	     * @param options.ascending - If `true`, the result will be in ascending order
    	     * @param options.nullsFirst - If `true`, `null`s appear first. If `false`,
    	     * `null`s appear last.
    	     * @param options.referencedTable - Set this to order a referenced table by
    	     * its columns
    	     * @param options.foreignTable - Deprecated, use `options.referencedTable`
    	     * instead
    	     */
    	    order(column, { ascending = true, nullsFirst, foreignTable, referencedTable = foreignTable, } = {}) {
    	        const key = referencedTable ? `${referencedTable}.order` : 'order';
    	        const existingOrder = this.url.searchParams.get(key);
    	        this.url.searchParams.set(key, `${existingOrder ? `${existingOrder},` : ''}${column}.${ascending ? 'asc' : 'desc'}${nullsFirst === undefined ? '' : nullsFirst ? '.nullsfirst' : '.nullslast'}`);
    	        return this;
    	    }
    	    /**
    	     * Limit the query result by `count`.
    	     *
    	     * @param count - The maximum number of rows to return
    	     * @param options - Named parameters
    	     * @param options.referencedTable - Set this to limit rows of referenced
    	     * tables instead of the parent table
    	     * @param options.foreignTable - Deprecated, use `options.referencedTable`
    	     * instead
    	     */
    	    limit(count, { foreignTable, referencedTable = foreignTable, } = {}) {
    	        const key = typeof referencedTable === 'undefined' ? 'limit' : `${referencedTable}.limit`;
    	        this.url.searchParams.set(key, `${count}`);
    	        return this;
    	    }
    	    /**
    	     * Limit the query result by starting at an offset `from` and ending at the offset `to`.
    	     * Only records within this range are returned.
    	     * This respects the query order and if there is no order clause the range could behave unexpectedly.
    	     * The `from` and `to` values are 0-based and inclusive: `range(1, 3)` will include the second, third
    	     * and fourth rows of the query.
    	     *
    	     * @param from - The starting index from which to limit the result
    	     * @param to - The last index to which to limit the result
    	     * @param options - Named parameters
    	     * @param options.referencedTable - Set this to limit rows of referenced
    	     * tables instead of the parent table
    	     * @param options.foreignTable - Deprecated, use `options.referencedTable`
    	     * instead
    	     */
    	    range(from, to, { foreignTable, referencedTable = foreignTable, } = {}) {
    	        const keyOffset = typeof referencedTable === 'undefined' ? 'offset' : `${referencedTable}.offset`;
    	        const keyLimit = typeof referencedTable === 'undefined' ? 'limit' : `${referencedTable}.limit`;
    	        this.url.searchParams.set(keyOffset, `${from}`);
    	        // Range is inclusive, so add 1
    	        this.url.searchParams.set(keyLimit, `${to - from + 1}`);
    	        return this;
    	    }
    	    /**
    	     * Set the AbortSignal for the fetch request.
    	     *
    	     * @param signal - The AbortSignal to use for the fetch request
    	     */
    	    abortSignal(signal) {
    	        this.signal = signal;
    	        return this;
    	    }
    	    /**
    	     * Return `data` as a single object instead of an array of objects.
    	     *
    	     * Query result must be one row (e.g. using `.limit(1)`), otherwise this
    	     * returns an error.
    	     */
    	    single() {
    	        this.headers.set('Accept', 'application/vnd.pgrst.object+json');
    	        return this;
    	    }
    	    /**
    	     * Return `data` as a single object instead of an array of objects.
    	     *
    	     * Query result must be zero or one row (e.g. using `.limit(1)`), otherwise
    	     * this returns an error.
    	     */
    	    maybeSingle() {
    	        // Temporary partial fix for https://github.com/supabase/postgrest-js/issues/361
    	        // Issue persists e.g. for `.insert([...]).select().maybeSingle()`
    	        if (this.method === 'GET') {
    	            this.headers.set('Accept', 'application/json');
    	        }
    	        else {
    	            this.headers.set('Accept', 'application/vnd.pgrst.object+json');
    	        }
    	        this.isMaybeSingle = true;
    	        return this;
    	    }
    	    /**
    	     * Return `data` as a string in CSV format.
    	     */
    	    csv() {
    	        this.headers.set('Accept', 'text/csv');
    	        return this;
    	    }
    	    /**
    	     * Return `data` as an object in [GeoJSON](https://geojson.org) format.
    	     */
    	    geojson() {
    	        this.headers.set('Accept', 'application/geo+json');
    	        return this;
    	    }
    	    /**
    	     * Return `data` as the EXPLAIN plan for the query.
    	     *
    	     * You need to enable the
    	     * [db_plan_enabled](https://supabase.com/docs/guides/database/debugging-performance#enabling-explain)
    	     * setting before using this method.
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.analyze - If `true`, the query will be executed and the
    	     * actual run time will be returned
    	     *
    	     * @param options.verbose - If `true`, the query identifier will be returned
    	     * and `data` will include the output columns of the query
    	     *
    	     * @param options.settings - If `true`, include information on configuration
    	     * parameters that affect query planning
    	     *
    	     * @param options.buffers - If `true`, include information on buffer usage
    	     *
    	     * @param options.wal - If `true`, include information on WAL record generation
    	     *
    	     * @param options.format - The format of the output, can be `"text"` (default)
    	     * or `"json"`
    	     */
    	    explain({ analyze = false, verbose = false, settings = false, buffers = false, wal = false, format = 'text', } = {}) {
    	        var _a;
    	        const options = [
    	            analyze ? 'analyze' : null,
    	            verbose ? 'verbose' : null,
    	            settings ? 'settings' : null,
    	            buffers ? 'buffers' : null,
    	            wal ? 'wal' : null,
    	        ]
    	            .filter(Boolean)
    	            .join('|');
    	        // An Accept header can carry multiple media types but postgrest-js always sends one
    	        const forMediatype = (_a = this.headers.get('Accept')) !== null && _a !== void 0 ? _a : 'application/json';
    	        this.headers.set('Accept', `application/vnd.pgrst.plan+${format}; for="${forMediatype}"; options=${options};`);
    	        if (format === 'json') {
    	            return this;
    	        }
    	        else {
    	            return this;
    	        }
    	    }
    	    /**
    	     * Rollback the query.
    	     *
    	     * `data` will still be returned, but the query is not committed.
    	     */
    	    rollback() {
    	        this.headers.append('Prefer', 'tx=rollback');
    	        return this;
    	    }
    	    /**
    	     * Override the type of the returned `data`.
    	     *
    	     * @typeParam NewResult - The new result type to override with
    	     * @deprecated Use overrideTypes<yourType, { merge: false }>() method at the end of your call chain instead
    	     */
    	    returns() {
    	        return this;
    	    }
    	    /**
    	     * Set the maximum number of rows that can be affected by the query.
    	     * Only available in PostgREST v13+ and only works with PATCH and DELETE methods.
    	     *
    	     * @param value - The maximum number of rows that can be affected
    	     */
    	    maxAffected(value) {
    	        this.headers.append('Prefer', 'handling=strict');
    	        this.headers.append('Prefer', `max-affected=${value}`);
    	        return this;
    	    }
    	}
    	PostgrestTransformBuilder$1.default = PostgrestTransformBuilder;
    	
    	return PostgrestTransformBuilder$1;
    }

    var hasRequiredPostgrestFilterBuilder;

    function requirePostgrestFilterBuilder () {
    	if (hasRequiredPostgrestFilterBuilder) return PostgrestFilterBuilder$1;
    	hasRequiredPostgrestFilterBuilder = 1;
    	var __importDefault = (PostgrestFilterBuilder$1 && PostgrestFilterBuilder$1.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(PostgrestFilterBuilder$1, "__esModule", { value: true });
    	const PostgrestTransformBuilder_1 = __importDefault(requirePostgrestTransformBuilder());
    	class PostgrestFilterBuilder extends PostgrestTransformBuilder_1.default {
    	    /**
    	     * Match only rows where `column` is equal to `value`.
    	     *
    	     * To check if the value of `column` is NULL, you should use `.is()` instead.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    eq(column, value) {
    	        this.url.searchParams.append(column, `eq.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is not equal to `value`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    neq(column, value) {
    	        this.url.searchParams.append(column, `neq.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is greater than `value`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    gt(column, value) {
    	        this.url.searchParams.append(column, `gt.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is greater than or equal to `value`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    gte(column, value) {
    	        this.url.searchParams.append(column, `gte.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is less than `value`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    lt(column, value) {
    	        this.url.searchParams.append(column, `lt.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is less than or equal to `value`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    lte(column, value) {
    	        this.url.searchParams.append(column, `lte.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches `pattern` case-sensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param pattern - The pattern to match with
    	     */
    	    like(column, pattern) {
    	        this.url.searchParams.append(column, `like.${pattern}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches all of `patterns` case-sensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param patterns - The patterns to match with
    	     */
    	    likeAllOf(column, patterns) {
    	        this.url.searchParams.append(column, `like(all).{${patterns.join(',')}}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches any of `patterns` case-sensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param patterns - The patterns to match with
    	     */
    	    likeAnyOf(column, patterns) {
    	        this.url.searchParams.append(column, `like(any).{${patterns.join(',')}}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches `pattern` case-insensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param pattern - The pattern to match with
    	     */
    	    ilike(column, pattern) {
    	        this.url.searchParams.append(column, `ilike.${pattern}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches all of `patterns` case-insensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param patterns - The patterns to match with
    	     */
    	    ilikeAllOf(column, patterns) {
    	        this.url.searchParams.append(column, `ilike(all).{${patterns.join(',')}}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` matches any of `patterns` case-insensitively.
    	     *
    	     * @param column - The column to filter on
    	     * @param patterns - The patterns to match with
    	     */
    	    ilikeAnyOf(column, patterns) {
    	        this.url.searchParams.append(column, `ilike(any).{${patterns.join(',')}}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` IS `value`.
    	     *
    	     * For non-boolean columns, this is only relevant for checking if the value of
    	     * `column` is NULL by setting `value` to `null`.
    	     *
    	     * For boolean columns, you can also set `value` to `true` or `false` and it
    	     * will behave the same way as `.eq()`.
    	     *
    	     * @param column - The column to filter on
    	     * @param value - The value to filter with
    	     */
    	    is(column, value) {
    	        this.url.searchParams.append(column, `is.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where `column` is included in the `values` array.
    	     *
    	     * @param column - The column to filter on
    	     * @param values - The values array to filter with
    	     */
    	    in(column, values) {
    	        const cleanedValues = Array.from(new Set(values))
    	            .map((s) => {
    	            // handle postgrest reserved characters
    	            // https://postgrest.org/en/v7.0.0/api.html#reserved-characters
    	            if (typeof s === 'string' && new RegExp('[,()]').test(s))
    	                return `"${s}"`;
    	            else
    	                return `${s}`;
    	        })
    	            .join(',');
    	        this.url.searchParams.append(column, `in.(${cleanedValues})`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for jsonb, array, and range columns. Match only rows where
    	     * `column` contains every element appearing in `value`.
    	     *
    	     * @param column - The jsonb, array, or range column to filter on
    	     * @param value - The jsonb, array, or range value to filter with
    	     */
    	    contains(column, value) {
    	        if (typeof value === 'string') {
    	            // range types can be inclusive '[', ']' or exclusive '(', ')' so just
    	            // keep it simple and accept a string
    	            this.url.searchParams.append(column, `cs.${value}`);
    	        }
    	        else if (Array.isArray(value)) {
    	            // array
    	            this.url.searchParams.append(column, `cs.{${value.join(',')}}`);
    	        }
    	        else {
    	            // json
    	            this.url.searchParams.append(column, `cs.${JSON.stringify(value)}`);
    	        }
    	        return this;
    	    }
    	    /**
    	     * Only relevant for jsonb, array, and range columns. Match only rows where
    	     * every element appearing in `column` is contained by `value`.
    	     *
    	     * @param column - The jsonb, array, or range column to filter on
    	     * @param value - The jsonb, array, or range value to filter with
    	     */
    	    containedBy(column, value) {
    	        if (typeof value === 'string') {
    	            // range
    	            this.url.searchParams.append(column, `cd.${value}`);
    	        }
    	        else if (Array.isArray(value)) {
    	            // array
    	            this.url.searchParams.append(column, `cd.{${value.join(',')}}`);
    	        }
    	        else {
    	            // json
    	            this.url.searchParams.append(column, `cd.${JSON.stringify(value)}`);
    	        }
    	        return this;
    	    }
    	    /**
    	     * Only relevant for range columns. Match only rows where every element in
    	     * `column` is greater than any element in `range`.
    	     *
    	     * @param column - The range column to filter on
    	     * @param range - The range to filter with
    	     */
    	    rangeGt(column, range) {
    	        this.url.searchParams.append(column, `sr.${range}`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for range columns. Match only rows where every element in
    	     * `column` is either contained in `range` or greater than any element in
    	     * `range`.
    	     *
    	     * @param column - The range column to filter on
    	     * @param range - The range to filter with
    	     */
    	    rangeGte(column, range) {
    	        this.url.searchParams.append(column, `nxl.${range}`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for range columns. Match only rows where every element in
    	     * `column` is less than any element in `range`.
    	     *
    	     * @param column - The range column to filter on
    	     * @param range - The range to filter with
    	     */
    	    rangeLt(column, range) {
    	        this.url.searchParams.append(column, `sl.${range}`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for range columns. Match only rows where every element in
    	     * `column` is either contained in `range` or less than any element in
    	     * `range`.
    	     *
    	     * @param column - The range column to filter on
    	     * @param range - The range to filter with
    	     */
    	    rangeLte(column, range) {
    	        this.url.searchParams.append(column, `nxr.${range}`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for range columns. Match only rows where `column` is
    	     * mutually exclusive to `range` and there can be no element between the two
    	     * ranges.
    	     *
    	     * @param column - The range column to filter on
    	     * @param range - The range to filter with
    	     */
    	    rangeAdjacent(column, range) {
    	        this.url.searchParams.append(column, `adj.${range}`);
    	        return this;
    	    }
    	    /**
    	     * Only relevant for array and range columns. Match only rows where
    	     * `column` and `value` have an element in common.
    	     *
    	     * @param column - The array or range column to filter on
    	     * @param value - The array or range value to filter with
    	     */
    	    overlaps(column, value) {
    	        if (typeof value === 'string') {
    	            // range
    	            this.url.searchParams.append(column, `ov.${value}`);
    	        }
    	        else {
    	            // array
    	            this.url.searchParams.append(column, `ov.{${value.join(',')}}`);
    	        }
    	        return this;
    	    }
    	    /**
    	     * Only relevant for text and tsvector columns. Match only rows where
    	     * `column` matches the query string in `query`.
    	     *
    	     * @param column - The text or tsvector column to filter on
    	     * @param query - The query text to match with
    	     * @param options - Named parameters
    	     * @param options.config - The text search configuration to use
    	     * @param options.type - Change how the `query` text is interpreted
    	     */
    	    textSearch(column, query, { config, type } = {}) {
    	        let typePart = '';
    	        if (type === 'plain') {
    	            typePart = 'pl';
    	        }
    	        else if (type === 'phrase') {
    	            typePart = 'ph';
    	        }
    	        else if (type === 'websearch') {
    	            typePart = 'w';
    	        }
    	        const configPart = config === undefined ? '' : `(${config})`;
    	        this.url.searchParams.append(column, `${typePart}fts${configPart}.${query}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows where each column in `query` keys is equal to its
    	     * associated value. Shorthand for multiple `.eq()`s.
    	     *
    	     * @param query - The object to filter with, with column names as keys mapped
    	     * to their filter values
    	     */
    	    match(query) {
    	        Object.entries(query).forEach(([column, value]) => {
    	            this.url.searchParams.append(column, `eq.${value}`);
    	        });
    	        return this;
    	    }
    	    /**
    	     * Match only rows which doesn't satisfy the filter.
    	     *
    	     * Unlike most filters, `opearator` and `value` are used as-is and need to
    	     * follow [PostgREST
    	     * syntax](https://postgrest.org/en/stable/api.html#operators). You also need
    	     * to make sure they are properly sanitized.
    	     *
    	     * @param column - The column to filter on
    	     * @param operator - The operator to be negated to filter with, following
    	     * PostgREST syntax
    	     * @param value - The value to filter with, following PostgREST syntax
    	     */
    	    not(column, operator, value) {
    	        this.url.searchParams.append(column, `not.${operator}.${value}`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows which satisfy at least one of the filters.
    	     *
    	     * Unlike most filters, `filters` is used as-is and needs to follow [PostgREST
    	     * syntax](https://postgrest.org/en/stable/api.html#operators). You also need
    	     * to make sure it's properly sanitized.
    	     *
    	     * It's currently not possible to do an `.or()` filter across multiple tables.
    	     *
    	     * @param filters - The filters to use, following PostgREST syntax
    	     * @param options - Named parameters
    	     * @param options.referencedTable - Set this to filter on referenced tables
    	     * instead of the parent table
    	     * @param options.foreignTable - Deprecated, use `referencedTable` instead
    	     */
    	    or(filters, { foreignTable, referencedTable = foreignTable, } = {}) {
    	        const key = referencedTable ? `${referencedTable}.or` : 'or';
    	        this.url.searchParams.append(key, `(${filters})`);
    	        return this;
    	    }
    	    /**
    	     * Match only rows which satisfy the filter. This is an escape hatch - you
    	     * should use the specific filter methods wherever possible.
    	     *
    	     * Unlike most filters, `opearator` and `value` are used as-is and need to
    	     * follow [PostgREST
    	     * syntax](https://postgrest.org/en/stable/api.html#operators). You also need
    	     * to make sure they are properly sanitized.
    	     *
    	     * @param column - The column to filter on
    	     * @param operator - The operator to filter with, following PostgREST syntax
    	     * @param value - The value to filter with, following PostgREST syntax
    	     */
    	    filter(column, operator, value) {
    	        this.url.searchParams.append(column, `${operator}.${value}`);
    	        return this;
    	    }
    	}
    	PostgrestFilterBuilder$1.default = PostgrestFilterBuilder;
    	
    	return PostgrestFilterBuilder$1;
    }

    var hasRequiredPostgrestQueryBuilder;

    function requirePostgrestQueryBuilder () {
    	if (hasRequiredPostgrestQueryBuilder) return PostgrestQueryBuilder$1;
    	hasRequiredPostgrestQueryBuilder = 1;
    	var __importDefault = (PostgrestQueryBuilder$1 && PostgrestQueryBuilder$1.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(PostgrestQueryBuilder$1, "__esModule", { value: true });
    	const PostgrestFilterBuilder_1 = __importDefault(requirePostgrestFilterBuilder());
    	class PostgrestQueryBuilder {
    	    constructor(url, { headers = {}, schema, fetch, }) {
    	        this.url = url;
    	        this.headers = new Headers(headers);
    	        this.schema = schema;
    	        this.fetch = fetch;
    	    }
    	    /**
    	     * Perform a SELECT query on the table or view.
    	     *
    	     * @param columns - The columns to retrieve, separated by commas. Columns can be renamed when returned with `customName:columnName`
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.head - When set to `true`, `data` will not be returned.
    	     * Useful if you only need the count.
    	     *
    	     * @param options.count - Count algorithm to use to count rows in the table or view.
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     */
    	    select(columns, { head = false, count, } = {}) {
    	        const method = head ? 'HEAD' : 'GET';
    	        // Remove whitespaces except when quoted
    	        let quoted = false;
    	        const cleanedColumns = (columns !== null && columns !== void 0 ? columns : '*')
    	            .split('')
    	            .map((c) => {
    	            if (/\s/.test(c) && !quoted) {
    	                return '';
    	            }
    	            if (c === '"') {
    	                quoted = !quoted;
    	            }
    	            return c;
    	        })
    	            .join('');
    	        this.url.searchParams.set('select', cleanedColumns);
    	        if (count) {
    	            this.headers.append('Prefer', `count=${count}`);
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url: this.url,
    	            headers: this.headers,
    	            schema: this.schema,
    	            fetch: this.fetch,
    	        });
    	    }
    	    /**
    	     * Perform an INSERT into the table or view.
    	     *
    	     * By default, inserted rows are not returned. To return it, chain the call
    	     * with `.select()`.
    	     *
    	     * @param values - The values to insert. Pass an object to insert a single row
    	     * or an array to insert multiple rows.
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.count - Count algorithm to use to count inserted rows.
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     *
    	     * @param options.defaultToNull - Make missing fields default to `null`.
    	     * Otherwise, use the default value for the column. Only applies for bulk
    	     * inserts.
    	     */
    	    insert(values, { count, defaultToNull = true, } = {}) {
    	        var _a;
    	        const method = 'POST';
    	        if (count) {
    	            this.headers.append('Prefer', `count=${count}`);
    	        }
    	        if (!defaultToNull) {
    	            this.headers.append('Prefer', `missing=default`);
    	        }
    	        if (Array.isArray(values)) {
    	            const columns = values.reduce((acc, x) => acc.concat(Object.keys(x)), []);
    	            if (columns.length > 0) {
    	                const uniqueColumns = [...new Set(columns)].map((column) => `"${column}"`);
    	                this.url.searchParams.set('columns', uniqueColumns.join(','));
    	            }
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url: this.url,
    	            headers: this.headers,
    	            schema: this.schema,
    	            body: values,
    	            fetch: (_a = this.fetch) !== null && _a !== void 0 ? _a : fetch,
    	        });
    	    }
    	    /**
    	     * Perform an UPSERT on the table or view. Depending on the column(s) passed
    	     * to `onConflict`, `.upsert()` allows you to perform the equivalent of
    	     * `.insert()` if a row with the corresponding `onConflict` columns doesn't
    	     * exist, or if it does exist, perform an alternative action depending on
    	     * `ignoreDuplicates`.
    	     *
    	     * By default, upserted rows are not returned. To return it, chain the call
    	     * with `.select()`.
    	     *
    	     * @param values - The values to upsert with. Pass an object to upsert a
    	     * single row or an array to upsert multiple rows.
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.onConflict - Comma-separated UNIQUE column(s) to specify how
    	     * duplicate rows are determined. Two rows are duplicates if all the
    	     * `onConflict` columns are equal.
    	     *
    	     * @param options.ignoreDuplicates - If `true`, duplicate rows are ignored. If
    	     * `false`, duplicate rows are merged with existing rows.
    	     *
    	     * @param options.count - Count algorithm to use to count upserted rows.
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     *
    	     * @param options.defaultToNull - Make missing fields default to `null`.
    	     * Otherwise, use the default value for the column. This only applies when
    	     * inserting new rows, not when merging with existing rows under
    	     * `ignoreDuplicates: false`. This also only applies when doing bulk upserts.
    	     */
    	    upsert(values, { onConflict, ignoreDuplicates = false, count, defaultToNull = true, } = {}) {
    	        var _a;
    	        const method = 'POST';
    	        this.headers.append('Prefer', `resolution=${ignoreDuplicates ? 'ignore' : 'merge'}-duplicates`);
    	        if (onConflict !== undefined)
    	            this.url.searchParams.set('on_conflict', onConflict);
    	        if (count) {
    	            this.headers.append('Prefer', `count=${count}`);
    	        }
    	        if (!defaultToNull) {
    	            this.headers.append('Prefer', 'missing=default');
    	        }
    	        if (Array.isArray(values)) {
    	            const columns = values.reduce((acc, x) => acc.concat(Object.keys(x)), []);
    	            if (columns.length > 0) {
    	                const uniqueColumns = [...new Set(columns)].map((column) => `"${column}"`);
    	                this.url.searchParams.set('columns', uniqueColumns.join(','));
    	            }
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url: this.url,
    	            headers: this.headers,
    	            schema: this.schema,
    	            body: values,
    	            fetch: (_a = this.fetch) !== null && _a !== void 0 ? _a : fetch,
    	        });
    	    }
    	    /**
    	     * Perform an UPDATE on the table or view.
    	     *
    	     * By default, updated rows are not returned. To return it, chain the call
    	     * with `.select()` after filters.
    	     *
    	     * @param values - The values to update with
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.count - Count algorithm to use to count updated rows.
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     */
    	    update(values, { count, } = {}) {
    	        var _a;
    	        const method = 'PATCH';
    	        if (count) {
    	            this.headers.append('Prefer', `count=${count}`);
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url: this.url,
    	            headers: this.headers,
    	            schema: this.schema,
    	            body: values,
    	            fetch: (_a = this.fetch) !== null && _a !== void 0 ? _a : fetch,
    	        });
    	    }
    	    /**
    	     * Perform a DELETE on the table or view.
    	     *
    	     * By default, deleted rows are not returned. To return it, chain the call
    	     * with `.select()` after filters.
    	     *
    	     * @param options - Named parameters
    	     *
    	     * @param options.count - Count algorithm to use to count deleted rows.
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     */
    	    delete({ count, } = {}) {
    	        var _a;
    	        const method = 'DELETE';
    	        if (count) {
    	            this.headers.append('Prefer', `count=${count}`);
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url: this.url,
    	            headers: this.headers,
    	            schema: this.schema,
    	            fetch: (_a = this.fetch) !== null && _a !== void 0 ? _a : fetch,
    	        });
    	    }
    	}
    	PostgrestQueryBuilder$1.default = PostgrestQueryBuilder;
    	
    	return PostgrestQueryBuilder$1;
    }

    var hasRequiredPostgrestClient;

    function requirePostgrestClient () {
    	if (hasRequiredPostgrestClient) return PostgrestClient$1;
    	hasRequiredPostgrestClient = 1;
    	var __importDefault = (PostgrestClient$1 && PostgrestClient$1.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(PostgrestClient$1, "__esModule", { value: true });
    	const PostgrestQueryBuilder_1 = __importDefault(requirePostgrestQueryBuilder());
    	const PostgrestFilterBuilder_1 = __importDefault(requirePostgrestFilterBuilder());
    	/**
    	 * PostgREST client.
    	 *
    	 * @typeParam Database - Types for the schema from the [type
    	 * generator](https://supabase.com/docs/reference/javascript/next/typescript-support)
    	 *
    	 * @typeParam SchemaName - Postgres schema to switch to. Must be a string
    	 * literal, the same one passed to the constructor. If the schema is not
    	 * `"public"`, this must be supplied manually.
    	 */
    	class PostgrestClient {
    	    // TODO: Add back shouldThrowOnError once we figure out the typings
    	    /**
    	     * Creates a PostgREST client.
    	     *
    	     * @param url - URL of the PostgREST endpoint
    	     * @param options - Named parameters
    	     * @param options.headers - Custom headers
    	     * @param options.schema - Postgres schema to switch to
    	     * @param options.fetch - Custom fetch
    	     */
    	    constructor(url, { headers = {}, schema, fetch, } = {}) {
    	        this.url = url;
    	        this.headers = new Headers(headers);
    	        this.schemaName = schema;
    	        this.fetch = fetch;
    	    }
    	    /**
    	     * Perform a query on a table or a view.
    	     *
    	     * @param relation - The table or view name to query
    	     */
    	    from(relation) {
    	        const url = new URL(`${this.url}/${relation}`);
    	        return new PostgrestQueryBuilder_1.default(url, {
    	            headers: new Headers(this.headers),
    	            schema: this.schemaName,
    	            fetch: this.fetch,
    	        });
    	    }
    	    /**
    	     * Select a schema to query or perform an function (rpc) call.
    	     *
    	     * The schema needs to be on the list of exposed schemas inside Supabase.
    	     *
    	     * @param schema - The schema to query
    	     */
    	    schema(schema) {
    	        return new PostgrestClient(this.url, {
    	            headers: this.headers,
    	            schema,
    	            fetch: this.fetch,
    	        });
    	    }
    	    /**
    	     * Perform a function call.
    	     *
    	     * @param fn - The function name to call
    	     * @param args - The arguments to pass to the function call
    	     * @param options - Named parameters
    	     * @param options.head - When set to `true`, `data` will not be returned.
    	     * Useful if you only need the count.
    	     * @param options.get - When set to `true`, the function will be called with
    	     * read-only access mode.
    	     * @param options.count - Count algorithm to use to count rows returned by the
    	     * function. Only applicable for [set-returning
    	     * functions](https://www.postgresql.org/docs/current/functions-srf.html).
    	     *
    	     * `"exact"`: Exact but slow count algorithm. Performs a `COUNT(*)` under the
    	     * hood.
    	     *
    	     * `"planned"`: Approximated but fast count algorithm. Uses the Postgres
    	     * statistics under the hood.
    	     *
    	     * `"estimated"`: Uses exact count for low numbers and planned count for high
    	     * numbers.
    	     */
    	    rpc(fn, args = {}, { head = false, get = false, count, } = {}) {
    	        var _a;
    	        let method;
    	        const url = new URL(`${this.url}/rpc/${fn}`);
    	        let body;
    	        if (head || get) {
    	            method = head ? 'HEAD' : 'GET';
    	            Object.entries(args)
    	                // params with undefined value needs to be filtered out, otherwise it'll
    	                // show up as `?param=undefined`
    	                .filter(([_, value]) => value !== undefined)
    	                // array values need special syntax
    	                .map(([name, value]) => [name, Array.isArray(value) ? `{${value.join(',')}}` : `${value}`])
    	                .forEach(([name, value]) => {
    	                url.searchParams.append(name, value);
    	            });
    	        }
    	        else {
    	            method = 'POST';
    	            body = args;
    	        }
    	        const headers = new Headers(this.headers);
    	        if (count) {
    	            headers.set('Prefer', `count=${count}`);
    	        }
    	        return new PostgrestFilterBuilder_1.default({
    	            method,
    	            url,
    	            headers,
    	            schema: this.schemaName,
    	            body,
    	            fetch: (_a = this.fetch) !== null && _a !== void 0 ? _a : fetch,
    	        });
    	    }
    	}
    	PostgrestClient$1.default = PostgrestClient;
    	
    	return PostgrestClient$1;
    }

    var hasRequiredCjs;

    function requireCjs () {
    	if (hasRequiredCjs) return cjs;
    	hasRequiredCjs = 1;
    	var __importDefault = (cjs && cjs.__importDefault) || function (mod) {
    	    return (mod && mod.__esModule) ? mod : { "default": mod };
    	};
    	Object.defineProperty(cjs, "__esModule", { value: true });
    	cjs.PostgrestError = cjs.PostgrestBuilder = cjs.PostgrestTransformBuilder = cjs.PostgrestFilterBuilder = cjs.PostgrestQueryBuilder = cjs.PostgrestClient = void 0;
    	// Always update wrapper.mjs when updating this file.
    	const PostgrestClient_1 = __importDefault(requirePostgrestClient());
    	cjs.PostgrestClient = PostgrestClient_1.default;
    	const PostgrestQueryBuilder_1 = __importDefault(requirePostgrestQueryBuilder());
    	cjs.PostgrestQueryBuilder = PostgrestQueryBuilder_1.default;
    	const PostgrestFilterBuilder_1 = __importDefault(requirePostgrestFilterBuilder());
    	cjs.PostgrestFilterBuilder = PostgrestFilterBuilder_1.default;
    	const PostgrestTransformBuilder_1 = __importDefault(requirePostgrestTransformBuilder());
    	cjs.PostgrestTransformBuilder = PostgrestTransformBuilder_1.default;
    	const PostgrestBuilder_1 = __importDefault(requirePostgrestBuilder());
    	cjs.PostgrestBuilder = PostgrestBuilder_1.default;
    	const PostgrestError_1 = __importDefault(requirePostgrestError());
    	cjs.PostgrestError = PostgrestError_1.default;
    	cjs.default = {
    	    PostgrestClient: PostgrestClient_1.default,
    	    PostgrestQueryBuilder: PostgrestQueryBuilder_1.default,
    	    PostgrestFilterBuilder: PostgrestFilterBuilder_1.default,
    	    PostgrestTransformBuilder: PostgrestTransformBuilder_1.default,
    	    PostgrestBuilder: PostgrestBuilder_1.default,
    	    PostgrestError: PostgrestError_1.default,
    	};
    	
    	return cjs;
    }

    var cjsExports = requireCjs();
    var index$1 = /*@__PURE__*/getDefaultExportFromCjs(cjsExports);

    const {
      PostgrestClient,
      PostgrestQueryBuilder,
      PostgrestFilterBuilder,
      PostgrestTransformBuilder,
      PostgrestBuilder,
      PostgrestError,
    } = index$1;

    // src/types.ts
    var InsForgeError = class _InsForgeError extends Error {
      constructor(message, statusCode, error, nextActions) {
        super(message);
        this.name = "InsForgeError";
        this.statusCode = statusCode;
        this.error = error;
        this.nextActions = nextActions;
      }
      static fromApiError(apiError) {
        return new _InsForgeError(
          apiError.message,
          apiError.statusCode,
          apiError.error,
          apiError.nextActions
        );
      }
    };

    // src/lib/logger.ts
    var SENSITIVE_HEADERS = ["authorization", "x-api-key", "cookie", "set-cookie"];
    var SENSITIVE_BODY_KEYS = [
      "password",
      "token",
      "accesstoken",
      "refreshtoken",
      "authorization",
      "secret",
      "apikey",
      "api_key",
      "email",
      "ssn",
      "creditcard",
      "credit_card"
    ];
    function redactHeaders(headers) {
      const redacted = {};
      for (const [key, value] of Object.entries(headers)) {
        if (SENSITIVE_HEADERS.includes(key.toLowerCase())) {
          redacted[key] = "***REDACTED***";
        } else {
          redacted[key] = value;
        }
      }
      return redacted;
    }
    function sanitizeBody(body) {
      if (body === null || body === void 0) {
        return body;
      }
      if (typeof body === "string") {
        try {
          const parsed = JSON.parse(body);
          return sanitizeBody(parsed);
        } catch {
          return body;
        }
      }
      if (Array.isArray(body)) {
        return body.map(sanitizeBody);
      }
      if (typeof body === "object") {
        const sanitized = {};
        for (const [key, value] of Object.entries(body)) {
          if (SENSITIVE_BODY_KEYS.includes(key.toLowerCase().replace(/[-_]/g, ""))) {
            sanitized[key] = "***REDACTED***";
          } else {
            sanitized[key] = sanitizeBody(value);
          }
        }
        return sanitized;
      }
      return body;
    }
    function formatBody(body) {
      if (body === void 0 || body === null) {
        return "";
      }
      if (typeof body === "string") {
        try {
          return JSON.stringify(JSON.parse(body), null, 2);
        } catch {
          return body;
        }
      }
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        return "[FormData]";
      }
      try {
        return JSON.stringify(body, null, 2);
      } catch {
        return "[Unserializable body]";
      }
    }
    var Logger = class {
      /**
       * Creates a new Logger instance.
       * @param debug - Set to true to enable console logging, or pass a custom log function
       */
      constructor(debug) {
        if (typeof debug === "function") {
          this.enabled = true;
          this.customLog = debug;
        } else {
          this.enabled = !!debug;
          this.customLog = null;
        }
      }
      /**
       * Logs a debug message at the info level.
       * @param message - The message to log
       * @param args - Additional arguments to pass to the log function
       */
      log(message, ...args) {
        if (!this.enabled) {
          return;
        }
        const formatted = `[InsForge Debug] ${message}`;
        if (this.customLog) {
          this.customLog(formatted, ...args);
        } else {
          console.log(formatted, ...args);
        }
      }
      /**
       * Logs a debug message at the warning level.
       * @param message - The message to log
       * @param args - Additional arguments to pass to the log function
       */
      warn(message, ...args) {
        if (!this.enabled) {
          return;
        }
        const formatted = `[InsForge Debug] ${message}`;
        if (this.customLog) {
          this.customLog(formatted, ...args);
        } else {
          console.warn(formatted, ...args);
        }
      }
      /**
       * Logs a debug message at the error level.
       * @param message - The message to log
       * @param args - Additional arguments to pass to the log function
       */
      error(message, ...args) {
        if (!this.enabled) {
          return;
        }
        const formatted = `[InsForge Debug] ${message}`;
        if (this.customLog) {
          this.customLog(formatted, ...args);
        } else {
          console.error(formatted, ...args);
        }
      }
      /**
       * Logs an outgoing HTTP request with method, URL, headers, and body.
       * Sensitive headers and body fields are automatically redacted.
       * @param method - HTTP method (GET, POST, etc.)
       * @param url - The full request URL
       * @param headers - Request headers (sensitive values will be redacted)
       * @param body - Request body (sensitive fields will be masked)
       */
      logRequest(method, url, headers, body) {
        if (!this.enabled) {
          return;
        }
        const parts = [`\u2192 ${method} ${url}`];
        if (headers && Object.keys(headers).length > 0) {
          parts.push(`  Headers: ${JSON.stringify(redactHeaders(headers))}`);
        }
        const formattedBody = formatBody(sanitizeBody(body));
        if (formattedBody) {
          const truncated = formattedBody.length > 1e3 ? formattedBody.slice(0, 1e3) + "... [truncated]" : formattedBody;
          parts.push(`  Body: ${truncated}`);
        }
        this.log(parts.join("\n"));
      }
      /**
       * Logs an incoming HTTP response with method, URL, status, duration, and body.
       * Error responses (4xx/5xx) are logged at the error level.
       * @param method - HTTP method (GET, POST, etc.)
       * @param url - The full request URL
       * @param status - HTTP response status code
       * @param durationMs - Request duration in milliseconds
       * @param body - Response body (sensitive fields will be masked, large bodies truncated)
       */
      logResponse(method, url, status, durationMs, body) {
        if (!this.enabled) {
          return;
        }
        const parts = [`\u2190 ${method} ${url} ${status} (${durationMs}ms)`];
        const formattedBody = formatBody(sanitizeBody(body));
        if (formattedBody) {
          const truncated = formattedBody.length > 1e3 ? formattedBody.slice(0, 1e3) + "... [truncated]" : formattedBody;
          parts.push(`  Body: ${truncated}`);
        }
        if (status >= 400) {
          this.error(parts.join("\n"));
        } else {
          this.log(parts.join("\n"));
        }
      }
    };

    // src/lib/token-manager.ts
    var AuthChangeEvent = {
      SIGNED_IN: "signedIn",
      SIGNED_OUT: "signedOut",
      TOKEN_REFRESHED: "tokenRefreshed"
    };
    var CSRF_TOKEN_COOKIE = "insforge_csrf_token";
    function getCsrfToken() {
      if (typeof document === "undefined") {
        return null;
      }
      const match = document.cookie.split(";").find((c) => c.trim().startsWith(`${CSRF_TOKEN_COOKIE}=`));
      if (!match) {
        return null;
      }
      return match.split("=")[1] || null;
    }
    function setCsrfToken(token) {
      if (typeof document === "undefined") {
        return;
      }
      const maxAge = 7 * 24 * 60 * 60;
      const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${CSRF_TOKEN_COOKIE}=${encodeURIComponent(token)}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    }
    function clearCsrfToken() {
      if (typeof document === "undefined") {
        return;
      }
      const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${CSRF_TOKEN_COOKIE}=; path=/; max-age=0; SameSite=Lax${secure}`;
    }
    var TokenManager = class {
      constructor() {
        // In-memory storage
        this.accessToken = null;
        this.user = null;
        this.authStateChangeCallbacks = /* @__PURE__ */ new Map();
      }
      /**
       * Save session in memory
       */
      saveSession(session, event = AuthChangeEvent.SIGNED_IN) {
        const tokenChanged = session.accessToken !== this.accessToken;
        this.accessToken = session.accessToken;
        this.user = session.user;
        if (tokenChanged) {
          this.notifyAuthStateChange(event);
        }
      }
      /**
       * Get current session
       */
      getSession() {
        if (!this.accessToken || !this.user) {
          return null;
        }
        return {
          accessToken: this.accessToken,
          user: this.user
        };
      }
      /**
       * Get access token
       */
      getAccessToken() {
        return this.accessToken;
      }
      /**
       * Set access token
       */
      setAccessToken(token, event = AuthChangeEvent.SIGNED_IN) {
        const tokenChanged = token !== this.accessToken;
        this.accessToken = token;
        if (tokenChanged) {
          this.notifyAuthStateChange(event);
        }
      }
      /**
       * Get user
       */
      getUser() {
        return this.user;
      }
      /**
       * Set user
       */
      setUser(user) {
        this.user = user;
      }
      /**
       * Clear in-memory session
       */
      clearSession() {
        const hadToken = this.accessToken !== null;
        this.accessToken = null;
        this.user = null;
        if (hadToken) {
          this.notifyAuthStateChange(AuthChangeEvent.SIGNED_OUT);
        }
      }
      onAuthStateChange(callback) {
        const id = Symbol("auth-state-change");
        this.authStateChangeCallbacks.set(id, callback);
        return () => this.authStateChangeCallbacks.delete(id);
      }
      notifyAuthStateChange(event) {
        for (const callback of this.authStateChangeCallbacks.values()) {
          try {
            callback(event);
          } catch (error) {
            console.error("Error in auth state change callback:", error);
          }
        }
      }
    };

    // src/lib/jwt.ts
    function decodeBase64Url(input) {
      const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized.padEnd(normalized.length + (4 - normalized.length % 4) % 4, "=");
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    function getJwtExpiration(token) {
      if (!token) {
        return null;
      }
      const [, payload] = token.split(".");
      if (!payload) {
        return null;
      }
      try {
        const parsed = JSON.parse(decodeBase64Url(payload));
        if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) {
          return null;
        }
        return new Date(parsed.exp * 1e3);
      } catch {
        return null;
      }
    }
    function isJwtExpiredOrExpiring(token, leewaySeconds = 60) {
      if (!token) {
        return false;
      }
      const expires = getJwtExpiration(token);
      if (!expires) {
        return true;
      }
      return expires.getTime() <= Date.now() + leewaySeconds * 1e3;
    }

    // src/lib/http-client.ts
    var RETRYABLE_STATUS_CODES = /* @__PURE__ */ new Set([500, 502, 503, 504]);
    var IDEMPOTENT_METHODS = /* @__PURE__ */ new Set(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"]);
    var REFRESHABLE_AUTH_ERROR_CODES = /* @__PURE__ */ new Set(["AUTH_UNAUTHORIZED", "PGRST301"]);
    function serializeBody(method, body, headers) {
      if (body === void 0) {
        return void 0;
      }
      if (method === "GET" || method === "HEAD") {
        return void 0;
      }
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        return body;
      }
      headers["Content-Type"] = "application/json;charset=UTF-8";
      return JSON.stringify(body);
    }
    async function parseResponse(response) {
      if (response.status === 204) {
        return void 0;
      }
      let data;
      const contentType = response.headers.get("content-type");
      try {
        if (contentType?.includes("json")) {
          data = await response.json();
        } else {
          data = await response.text();
        }
      } catch (parseErr) {
        throw new InsForgeError(
          `Failed to parse response body: ${parseErr?.message || "Unknown error"}`,
          response.status,
          response.ok ? "PARSE_ERROR" : "REQUEST_FAILED"
        );
      }
      if (!response.ok) {
        if (data && typeof data === "object" && "error" in data) {
          data.statusCode ?? (data.statusCode = data.status ?? response.status);
          const error = InsForgeError.fromApiError(data);
          Object.keys(data).forEach((key) => {
            if (key !== "error" && key !== "message" && key !== "statusCode") {
              error[key] = data[key];
            }
          });
          throw error;
        }
        throw new InsForgeError(
          `Request failed: ${response.statusText}`,
          response.status,
          "REQUEST_FAILED"
        );
      }
      return data;
    }
    var HttpClient = class {
      /**
       * Creates a new HttpClient instance.
       * @param config - SDK configuration including baseUrl, timeout, retry settings, and fetch implementation.
       * @param tokenManager - Token manager for session persistence.
       * @param logger - Optional logger instance for request/response debugging.
       */
      constructor(config, tokenManager, logger) {
        this.userToken = null;
        this.isRefreshing = false;
        this.refreshPromise = null;
        this.refreshToken = null;
        this.config = config;
        this.baseUrl = config.baseUrl || "http://localhost:7130";
        this.fetch = config.fetch || (globalThis.fetch ? globalThis.fetch.bind(globalThis) : void 0);
        this.anonKey = config.anonKey;
        this.defaultHeaders = {
          ...config.headers
        };
        this.tokenManager = tokenManager ?? new TokenManager();
        this.logger = logger || new Logger(false);
        this.timeout = config.timeout ?? 3e4;
        this.retryCount = config.retryCount ?? 3;
        this.retryDelay = config.retryDelay ?? 500;
        if (!this.fetch) {
          throw new Error(
            "Fetch is not available. Please provide a fetch implementation in the config."
          );
        }
      }
      /**
       * Builds a full URL from a path and optional query parameters.
       * Normalizes PostgREST select parameters for proper syntax.
       */
      buildUrl(path, params) {
        const url = new URL(path, this.baseUrl);
        if (params) {
          Object.entries(params).forEach(([key, value]) => {
            if (key === "select") {
              let normalizedValue = value.replace(/\s+/g, " ").trim();
              normalizedValue = normalizedValue.replace(/\s*\(\s*/g, "(").replace(/\s*\)\s*/g, ")").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/,\s+(?=[^()]*\))/g, ",");
              url.searchParams.append(key, normalizedValue);
            } else {
              url.searchParams.append(key, value);
            }
          });
        }
        return url.toString();
      }
      /** Checks if an HTTP status code is eligible for retry (5xx server errors). */
      isRetryableStatus(status) {
        return RETRYABLE_STATUS_CODES.has(status);
      }
      /**
       * Computes the delay before the next retry using exponential backoff with jitter.
       * @param attempt - The current retry attempt number (1-based).
       * @returns Delay in milliseconds.
       */
      computeRetryDelay(attempt) {
        const base = this.retryDelay * Math.pow(2, attempt - 1);
        const jitter = base * (0.85 + Math.random() * 0.3);
        return Math.round(jitter);
      }
      shouldRefreshAccessToken(statusCode, errorCode, authToken, options = {}) {
        return statusCode === 401 && REFRESHABLE_AUTH_ERROR_CODES.has(errorCode ?? "") && !this.config.isServerMode && !this.config.accessToken && !this.config.edgeFunctionToken && !options.skipAuthRefresh && authToken !== null;
      }
      async fetchWithRetry(args) {
        const { method, url, headers, body, fetchOptions, callerSignal, maxAttempts } = args;
        let lastError;
        for (let attempt = 0; attempt <= maxAttempts; attempt++) {
          if (attempt > 0) {
            const delay = this.computeRetryDelay(attempt);
            this.logger.warn(`Retry ${attempt}/${maxAttempts} for ${method} ${url} in ${delay}ms`);
            if (callerSignal?.aborted) {
              throw callerSignal.reason;
            }
            await new Promise((resolve, reject) => {
              const onAbort = () => {
                clearTimeout(timer2);
                reject(callerSignal.reason);
              };
              const timer2 = setTimeout(() => {
                if (callerSignal) {
                  callerSignal.removeEventListener("abort", onAbort);
                }
                resolve();
              }, delay);
              if (callerSignal) {
                callerSignal.addEventListener("abort", onAbort, { once: true });
              }
            });
          }
          let controller;
          let timer;
          if (this.timeout > 0 || callerSignal) {
            controller = new AbortController();
            if (this.timeout > 0) {
              timer = setTimeout(() => controller.abort(), this.timeout);
            }
            if (callerSignal) {
              if (callerSignal.aborted) {
                controller.abort(callerSignal.reason);
              } else {
                const onCallerAbort = () => controller.abort(callerSignal.reason);
                callerSignal.addEventListener("abort", onCallerAbort, {
                  once: true
                });
                controller.signal.addEventListener(
                  "abort",
                  () => {
                    callerSignal.removeEventListener("abort", onCallerAbort);
                  },
                  { once: true }
                );
              }
            }
          }
          try {
            const response = await this.fetch(url, {
              method,
              headers,
              body,
              ...fetchOptions,
              ...controller ? { signal: controller.signal } : {}
            });
            if (this.isRetryableStatus(response.status) && attempt < maxAttempts) {
              if (timer !== void 0) {
                clearTimeout(timer);
              }
              await response.body?.cancel();
              lastError = new InsForgeError(
                `Server error: ${response.status} ${response.statusText}`,
                response.status,
                "SERVER_ERROR"
              );
              continue;
            }
            if (timer !== void 0) {
              clearTimeout(timer);
            }
            return response;
          } catch (err) {
            if (timer !== void 0) {
              clearTimeout(timer);
            }
            if (err?.name === "AbortError") {
              if (controller && controller.signal.aborted && this.timeout > 0 && !callerSignal?.aborted) {
                throw new InsForgeError(
                  `Request timed out after ${this.timeout}ms`,
                  408,
                  "REQUEST_TIMEOUT"
                );
              }
              throw err;
            }
            if (attempt < maxAttempts) {
              lastError = err;
              continue;
            }
            throw new InsForgeError(
              `Network request failed: ${err?.message || "Unknown error"}`,
              0,
              "NETWORK_ERROR"
            );
          }
        }
        throw lastError || new InsForgeError("Request failed after all retry attempts", 0, "NETWORK_ERROR");
      }
      /**
       * Performs an HTTP request with automatic retry and timeout handling.
       * Retries on network errors and 5xx server errors with exponential backoff.
       * Client errors (4xx) and timeouts are thrown immediately without retry.
       * @param method - HTTP method (GET, POST, PUT, PATCH, DELETE).
       * @param path - API path relative to the base URL.
       * @param options - Optional request configuration including headers, body, and query params.
       * @returns Parsed response data.
       * @throws {InsForgeError} On timeout, network failure, or HTTP error responses.
       */
      async handleRequest(method, path, options = {}, tokenOverride) {
        const {
          params,
          headers = {},
          body,
          skipAuthRefresh: _skipAuthRefresh,
          signal: callerSignal,
          ...fetchOptions
        } = options;
        const url = this.buildUrl(path, params);
        const startTime = Date.now();
        const canRetry = IDEMPOTENT_METHODS.has(method.toUpperCase()) || options.idempotent === true;
        const maxAttempts = canRetry ? this.retryCount : 0;
        const requestHeaders = {
          ...this.defaultHeaders
        };
        const authToken = tokenOverride ?? this.userToken ?? this.anonKey;
        if (authToken) {
          requestHeaders["Authorization"] = `Bearer ${authToken}`;
        }
        const processedBody = serializeBody(method, body, requestHeaders);
        const setRequestHeader = (key, value) => {
          if (key.toLowerCase() === "authorization") {
            delete requestHeaders["Authorization"];
            delete requestHeaders["authorization"];
            requestHeaders["Authorization"] = value;
            return;
          }
          requestHeaders[key] = value;
        };
        if (headers instanceof Headers) {
          headers.forEach((value, key) => {
            setRequestHeader(key, value);
          });
        } else if (Array.isArray(headers)) {
          headers.forEach(([key, value]) => {
            setRequestHeader(key, value);
          });
        } else {
          Object.entries(headers).forEach(([key, value]) => {
            setRequestHeader(key, value);
          });
        }
        this.logger.logRequest(method, url, requestHeaders, processedBody);
        const response = await this.fetchWithRetry({
          method,
          url,
          headers: requestHeaders,
          body: processedBody,
          fetchOptions,
          callerSignal,
          maxAttempts
        });
        let data;
        try {
          data = await parseResponse(response);
        } catch (err) {
          if (err instanceof InsForgeError) {
            this.logger.logResponse(
              method,
              url,
              err.statusCode || response.status,
              Date.now() - startTime,
              err
            );
          }
          throw err;
        }
        this.logger.logResponse(method, url, response.status, Date.now() - startTime, data);
        return data;
      }
      async request(method, path, options = {}) {
        const tokenUsed = this.userToken;
        try {
          return await this.handleRequest(method, path, { ...options }, tokenUsed);
        } catch (error) {
          if (!(error instanceof InsForgeError) || !this.shouldRefreshAccessToken(error.statusCode, error.error, tokenUsed, options)) {
            throw error;
          }
          if (tokenUsed !== this.userToken) {
            if (this.userToken === null) {
              throw error;
            }
            return await this.handleRequest(
              method,
              path,
              {
                ...options,
                skipAuthRefresh: true
              },
              this.userToken
            );
          }
          try {
            await this.refreshAndSaveSession();
          } catch (error2) {
            if (error2 instanceof InsForgeError && (error2.statusCode === 401 || error2.statusCode === 403)) {
              this.clearAuthSession();
            }
            throw error2;
          }
          return await this.handleRequest(method, path, {
            ...options,
            skipAuthRefresh: true
          });
        }
      }
      /**
       * Performs an SDK-configured fetch and returns the raw Response.
       * This is used by clients such as postgrest-js that need to own response
       * parsing while still sharing SDK auth and refresh behavior.
       */
      async rawFetch(input, init, options = {}) {
        const request = typeof Request !== "undefined" && input instanceof Request ? input : void 0;
        const {
          method: initMethod,
          headers: initHeaders,
          body: initBody,
          signal: initSignal,
          ...fetchOptions
        } = init ?? {};
        const method = initMethod ?? request?.method ?? "GET";
        const url = request?.url ?? input.toString();
        const startTime = Date.now();
        const tokenUsed = this.userToken;
        const headers = new Headers({
          ...this.defaultHeaders
        });
        const authToken = tokenUsed ?? this.anonKey;
        if (authToken) {
          headers.set("Authorization", `Bearer ${authToken}`);
        }
        request?.headers.forEach((value, key) => {
          headers.set(key, value);
        });
        new Headers(initHeaders).forEach((value, key) => {
          headers.set(key, value);
        });
        const requestHeaders = {};
        headers.forEach((value, key) => {
          requestHeaders[key] = value;
        });
        const sourceBody = initBody ?? request?.body ?? void 0;
        let body = sourceBody;
        let retryInit = init;
        if (typeof ReadableStream !== "undefined" && sourceBody instanceof ReadableStream) {
          body = await new Response(sourceBody).arrayBuffer();
          retryInit = { ...init ?? {}, body };
        }
        const callerSignal = initSignal ?? request?.signal;
        const maxAttempts = IDEMPOTENT_METHODS.has(method.toUpperCase()) ? this.retryCount : 0;
        this.logger.logRequest(method, url, requestHeaders, body);
        const response = await this.fetchWithRetry({
          method,
          url,
          headers: requestHeaders,
          body,
          fetchOptions,
          callerSignal,
          maxAttempts
        });
        this.logger.logResponse(method, url, response.status, Date.now() - startTime);
        let errorCode = null;
        if (response.status === 401) {
          try {
            const data = await response.clone().json();
            if (data && typeof data === "object") {
              const candidate = data.error ?? data.code;
              if (typeof candidate === "string") {
                errorCode = candidate;
              }
            }
          } catch {
          }
        }
        if (!this.shouldRefreshAccessToken(response.status, errorCode, tokenUsed, options)) {
          return response;
        }
        if (tokenUsed !== this.userToken) {
          if (this.userToken === null) {
            return response;
          }
          const retryHeaders2 = new Headers(initHeaders);
          retryHeaders2.set("Authorization", `Bearer ${this.userToken}`);
          return await this.rawFetch(
            input,
            { ...retryInit, headers: retryHeaders2 },
            { skipAuthRefresh: true }
          );
        }
        let newTokenData;
        try {
          newTokenData = await this.refreshAndSaveSession();
        } catch (error) {
          if (error instanceof InsForgeError && (error.statusCode === 401 || error.statusCode === 403)) {
            this.clearAuthSession();
          }
          throw error;
        }
        const retryHeaders = new Headers(initHeaders);
        retryHeaders.set("Authorization", `Bearer ${newTokenData.accessToken}`);
        return await this.rawFetch(
          input,
          { ...retryInit, headers: retryHeaders },
          { skipAuthRefresh: true }
        );
      }
      /** Performs a GET request. */
      get(path, options) {
        return this.request("GET", path, options);
      }
      /** Performs a POST request with an optional JSON body. */
      post(path, body, options) {
        return this.request("POST", path, { ...options, body });
      }
      /** Performs a PUT request with an optional JSON body. */
      put(path, body, options) {
        return this.request("PUT", path, { ...options, body });
      }
      /** Performs a PATCH request with an optional JSON body. */
      patch(path, body, options) {
        return this.request("PATCH", path, { ...options, body });
      }
      /** Performs a DELETE request. */
      delete(path, options) {
        return this.request("DELETE", path, options);
      }
      /** Sets or clears the user authentication token for subsequent requests. */
      setAuthToken(token) {
        this.userToken = token;
      }
      setRefreshToken(token) {
        this.refreshToken = token;
      }
      /** Returns the current default headers including the authorization header if set. */
      getHeaders() {
        const headers = { ...this.defaultHeaders };
        const authToken = this.userToken || this.anonKey;
        if (authToken) {
          headers["Authorization"] = `Bearer ${authToken}`;
        }
        return headers;
      }
      async refreshAccessToken() {
        if (this.isRefreshing) {
          return this.refreshPromise;
        }
        this.isRefreshing = true;
        this.refreshPromise = (async () => {
          try {
            const csrfToken = getCsrfToken();
            const body = this.refreshToken ? { refreshToken: this.refreshToken } : void 0;
            const response = await this.handleRequest(
              "POST",
              this.refreshToken ? "/api/auth/refresh?client_type=mobile" : "/api/auth/refresh",
              {
                body,
                headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {},
                credentials: "include"
              }
            );
            return response;
          } finally {
            this.isRefreshing = false;
            this.refreshPromise = null;
          }
        })();
        return this.refreshPromise;
      }
      /** Returns a token safe to use for a new connection handshake. */
      async getValidAccessToken(leewaySeconds = 60) {
        const accessToken = this.tokenManager.getAccessToken() ?? this.userToken;
        if (!accessToken || !isJwtExpiredOrExpiring(accessToken, leewaySeconds)) {
          return accessToken;
        }
        const canRefresh = !this.config.isServerMode && !this.config.accessToken && !this.config.edgeFunctionToken && this.userToken !== null;
        if (!canRefresh) {
          return accessToken;
        }
        try {
          const refreshed = await this.refreshAndSaveSession();
          return refreshed.accessToken;
        } catch (error) {
          if (error instanceof InsForgeError && (error.statusCode === 401 || error.statusCode === 403) && this.userToken === accessToken) {
            this.clearAuthSession();
          }
          throw error;
        }
      }
      async refreshAndSaveSession() {
        const newTokenData = await this.refreshAccessToken();
        this.setAuthToken(newTokenData.accessToken);
        this.tokenManager.saveSession(newTokenData, AuthChangeEvent.TOKEN_REFRESHED);
        if (newTokenData.csrfToken) {
          setCsrfToken(newTokenData.csrfToken);
        }
        if (newTokenData.refreshToken) {
          this.setRefreshToken(newTokenData.refreshToken);
        }
        return newTokenData;
      }
      clearAuthSession() {
        this.tokenManager.clearSession();
        this.userToken = null;
        this.refreshToken = null;
        clearCsrfToken();
      }
    };

    // src/modules/auth/helpers.ts
    var PKCE_VERIFIER_KEY = "insforge_pkce_verifier";
    async function getWebCrypto() {
      const webCrypto = globalThis.crypto;
      if (typeof webCrypto?.getRandomValues === "function" && webCrypto.subtle) {
        return webCrypto;
      }
      if (typeof process !== "undefined" && process.versions?.node) {
        const { webcrypto } = await import('crypto');
        return webcrypto;
      }
      throw new Error("Web Crypto API is not available in this environment");
    }
    function base64UrlEncode(buffer) {
      const base64 = btoa(String.fromCharCode(...buffer));
      return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    async function generateCodeVerifier() {
      const webCrypto = await getWebCrypto();
      const array = new Uint8Array(32);
      webCrypto.getRandomValues(array);
      return base64UrlEncode(array);
    }
    async function generateCodeChallenge(verifier) {
      const webCrypto = await getWebCrypto();
      const encoder = new TextEncoder();
      const data = encoder.encode(verifier);
      const hash = await webCrypto.subtle.digest("SHA-256", data);
      return base64UrlEncode(new Uint8Array(hash));
    }
    function storePkceVerifier(verifier) {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
      }
    }
    function retrievePkceVerifier() {
      if (typeof sessionStorage === "undefined") {
        return null;
      }
      const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
      if (verifier) {
        sessionStorage.removeItem(PKCE_VERIFIER_KEY);
      }
      return verifier;
    }
    function wrapError(error, fallbackMessage) {
      if (error instanceof InsForgeError) {
        return { data: null, error };
      }
      return {
        data: null,
        error: new InsForgeError(
          error instanceof Error ? error.message : fallbackMessage,
          500,
          "UNEXPECTED_ERROR"
        )
      };
    }
    function cleanUrlParams(...params) {
      if (typeof window === "undefined") {
        return;
      }
      const url = new URL(window.location.href);
      params.forEach((p) => url.searchParams.delete(p));
      window.history.replaceState({}, document.title, url.toString());
    }
    var Auth = class {
      constructor(http, tokenManager, options = {}) {
        this.http = http;
        this.tokenManager = tokenManager;
        this.options = options;
        this.authCallbackHandled = options.detectOAuthCallback === false ? Promise.resolve() : this.detectAuthCallback();
      }
      isServerMode() {
        return !!this.options.isServerMode;
      }
      /** Subscribe to SDK authentication state changes. */
      onAuthStateChange(callback) {
        return this.tokenManager.onAuthStateChange(callback);
      }
      /**
       * Save session from API response
       * Handles token storage, CSRF token, and HTTP auth header
       */
      saveSessionFromResponse(response, event = AuthChangeEvent.SIGNED_IN) {
        if (!response.accessToken || !response.user) {
          return false;
        }
        const session = {
          accessToken: response.accessToken,
          user: response.user
        };
        if (!this.isServerMode() && response.csrfToken) {
          setCsrfToken(response.csrfToken);
        }
        if (!this.isServerMode()) {
          this.tokenManager.saveSession(session, event);
        }
        this.http.setAuthToken(response.accessToken);
        this.http.setRefreshToken(response.refreshToken ?? null);
        return true;
      }
      // ============================================================================
      // OAuth Callback Detection (runs on initialization)
      // ============================================================================
      /**
       * Detect and handle OAuth callback parameters in URL
       * Supports PKCE flow (insforge_code)
       */
      async detectAuthCallback() {
        if (this.isServerMode() || typeof window === "undefined") {
          return;
        }
        try {
          const params = new URLSearchParams(window.location.search);
          const error = params.get("error");
          if (error) {
            cleanUrlParams("error");
            console.debug("OAuth callback error:", error);
            return;
          }
          const code = params.get("insforge_code");
          if (code) {
            cleanUrlParams("insforge_code");
            const { error: exchangeError } = await this.exchangeOAuthCode(code);
            if (exchangeError) {
              console.debug("OAuth code exchange failed:", exchangeError.message);
            }
            return;
          }
        } catch (error) {
          console.debug("OAuth callback detection skipped:", error);
        }
      }
      // ============================================================================
      // Sign Up / Sign In / Sign Out
      // ============================================================================
      async signUp(request) {
        try {
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/users?client_type=mobile" : "/api/auth/users",
            request,
            { credentials: "include", skipAuthRefresh: true }
          );
          if (response.accessToken && response.user) {
            this.saveSessionFromResponse(response);
          }
          if (response.refreshToken) {
            this.http.setRefreshToken(response.refreshToken);
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during sign up");
        }
      }
      async signInWithPassword(request) {
        try {
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/sessions?client_type=mobile" : "/api/auth/sessions",
            request,
            { credentials: "include", skipAuthRefresh: true }
          );
          this.saveSessionFromResponse(response);
          if (response.refreshToken) {
            this.http.setRefreshToken(response.refreshToken);
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during sign in");
        }
      }
      /**
       * Send a one-time sign-in code to an email address.
       *
       * The response is intentionally generic whether or not an account exists, to
       * avoid account enumeration. Complete the flow with {@link Auth.verifyOtp}.
       */
      async signInWithOtp(request) {
        try {
          const response = await this.http.post(
            "/api/auth/email/send-otp",
            request,
            { skipAuthRefresh: true }
          );
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while sending the sign-in code");
        }
      }
      /**
       * Verify an email sign-in code and create a session.
       *
       * If the email is new, a verified passwordless user is created; `name` sets
       * the display name only on that first-time creation.
       */
      async verifyOtp(request) {
        try {
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/sessions?client_type=mobile" : "/api/auth/sessions",
            // method is set last so it can never be clobbered by an untyped caller's payload.
            { ...request, method: "otp" },
            { credentials: "include", skipAuthRefresh: true }
          );
          this.saveSessionFromResponse(response);
          if (response.refreshToken) {
            this.http.setRefreshToken(response.refreshToken);
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during sign in");
        }
      }
      async signOut() {
        try {
          try {
            const serverMode = this.isServerMode();
            const csrfToken = !serverMode ? getCsrfToken() : null;
            await this.http.post(
              serverMode ? "/api/auth/logout?client_type=mobile" : "/api/auth/logout",
              void 0,
              {
                credentials: "include",
                skipAuthRefresh: true,
                ...csrfToken ? { headers: { "X-CSRF-Token": csrfToken } } : {}
              }
            );
          } catch {
          }
          this.tokenManager.clearSession();
          this.http.setAuthToken(null);
          this.http.setRefreshToken(null);
          if (!this.isServerMode()) {
            clearCsrfToken();
          }
          return { error: null };
        } catch {
          return {
            error: new InsForgeError("Failed to sign out", 500, "SIGNOUT_ERROR")
          };
        }
      }
      async signInWithOAuth(providerOrOptions, options) {
        try {
          let signInOptions;
          if (typeof providerOrOptions === "object") {
            signInOptions = providerOrOptions;
          } else if (options) {
            signInOptions = { provider: providerOrOptions, ...options };
          } else {
            return {
              data: {},
              error: new InsForgeError(
                "OAuth sign-in options are required",
                400,
                ERROR_CODES.INVALID_INPUT
              )
            };
          }
          if (!signInOptions || !signInOptions.redirectTo) {
            return {
              data: {},
              error: new InsForgeError("Redirect URI is required", 400, ERROR_CODES.INVALID_INPUT)
            };
          }
          const { provider } = signInOptions;
          const providerKey = encodeURIComponent(provider.toLowerCase());
          const codeVerifier = await generateCodeVerifier();
          const codeChallenge = await generateCodeChallenge(codeVerifier);
          storePkceVerifier(codeVerifier);
          const params = {
            ...signInOptions.additionalParams ?? {},
            redirect_uri: signInOptions.redirectTo,
            code_challenge: codeChallenge
          };
          const isBuiltInProvider = oAuthProvidersSchema.options.includes(
            providerKey
          );
          const oauthPath = isBuiltInProvider ? `/api/auth/oauth/${providerKey}` : `/api/auth/oauth/custom/${providerKey}`;
          const response = await this.http.get(oauthPath, {
            params,
            skipAuthRefresh: true
          });
          if (!this.isServerMode() && typeof window !== "undefined" && !signInOptions.skipBrowserRedirect) {
            window.location.href = response.authUrl;
            return { data: {}, error: null };
          }
          return {
            data: { url: response.authUrl, provider: providerKey, codeVerifier },
            error: null
          };
        } catch (error) {
          if (error instanceof InsForgeError) {
            return { data: {}, error };
          }
          return {
            data: {},
            error: new InsForgeError(
              "An unexpected error occurred during OAuth initialization",
              500,
              "UNEXPECTED_ERROR"
            )
          };
        }
      }
      /**
       * Exchange OAuth authorization code for tokens (PKCE flow)
       * Called automatically on initialization when insforge_code is in URL
       */
      async exchangeOAuthCode(code, codeVerifier) {
        try {
          const verifier = codeVerifier ?? retrievePkceVerifier();
          if (!verifier) {
            return {
              data: null,
              error: new InsForgeError(
                "PKCE code verifier not found. Ensure signInWithOAuth was called in the same browser session.",
                400,
                "PKCE_VERIFIER_MISSING"
              )
            };
          }
          const request = {
            code,
            code_verifier: verifier
          };
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/oauth/exchange?client_type=mobile" : "/api/auth/oauth/exchange",
            request,
            { credentials: "include", skipAuthRefresh: true }
          );
          this.saveSessionFromResponse(response);
          return {
            data: response,
            error: null
          };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during OAuth code exchange");
        }
      }
      /**
       * Sign in with an ID token from a native SDK (Google One Tap, etc.)
       * Use this for native mobile apps or Google One Tap on web.
       *
       * @param credentials.provider - The identity provider (currently only 'google' is supported)
       * @param credentials.token - The ID token from the native SDK
       */
      async signInWithIdToken(credentials) {
        try {
          const { provider, token } = credentials;
          const response = await this.http.post(
            "/api/auth/id-token?client_type=mobile",
            { provider, token },
            { credentials: "include", skipAuthRefresh: true }
          );
          this.saveSessionFromResponse(response);
          if (response.refreshToken) {
            this.http.setRefreshToken(response.refreshToken);
          }
          return {
            data: response,
            error: null
          };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during ID token sign in");
        }
      }
      // ============================================================================
      // Session Management
      // ============================================================================
      /**
       * Refresh the current auth session.
       *
       * Browser mode:
       * - Uses httpOnly refresh cookie and optional CSRF header.
       *
       * Legacy server mode (`isServerMode: true`):
       * - Uses mobile auth flow and requires `refreshToken` in request body.
       *
       * SSR apps should prefer `createRefreshAuthRouter()` / `refreshAuth()` from
       * `@insforge/sdk/ssr`.
       */
      async refreshSession(options) {
        try {
          if (this.isServerMode() && !options?.refreshToken) {
            return {
              data: null,
              error: new InsForgeError(
                "refreshToken is required when refreshing session in server mode",
                400,
                ERROR_CODES.AUTH_UNAUTHORIZED
              )
            };
          }
          const csrfToken = !this.isServerMode() ? getCsrfToken() : null;
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/refresh?client_type=mobile" : "/api/auth/refresh",
            this.isServerMode() ? { refresh_token: options?.refreshToken } : void 0,
            {
              headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {},
              credentials: "include",
              skipAuthRefresh: true
            }
          );
          if (response.accessToken) {
            this.saveSessionFromResponse(response, AuthChangeEvent.TOKEN_REFRESHED);
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred during session refresh");
        }
      }
      /**
       * Get current user, automatically waits for pending OAuth callback
       */
      async getCurrentUser() {
        await this.authCallbackHandled;
        try {
          if (this.isServerMode()) {
            const accessToken = this.tokenManager.getAccessToken();
            if (!accessToken) {
              return { data: { user: null }, error: null };
            }
            this.http.setAuthToken(accessToken);
            const response = await this.http.get("/api/auth/sessions/current");
            const user = response.user ?? null;
            return { data: { user }, error: null };
          }
          const session = this.tokenManager.getSession();
          if (session) {
            this.http.setAuthToken(session.accessToken);
            return { data: { user: session.user }, error: null };
          }
          if (typeof window !== "undefined") {
            const { data: refreshed, error: refreshError } = await this.refreshSession();
            if (refreshError) {
              return { data: { user: null }, error: refreshError };
            }
            if (refreshed?.accessToken) {
              return { data: { user: refreshed.user ?? null }, error: null };
            }
          }
          return { data: { user: null }, error: null };
        } catch (error) {
          if (error instanceof InsForgeError) {
            return { data: { user: null }, error };
          }
          return {
            data: { user: null },
            error: new InsForgeError(
              "An unexpected error occurred while getting user",
              500,
              "UNEXPECTED_ERROR"
            )
          };
        }
      }
      // ============================================================================
      // Profile Management
      // ============================================================================
      async getProfile(userId) {
        try {
          const response = await this.http.get(`/api/auth/profiles/${userId}`);
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while fetching user profile");
        }
      }
      async setProfile(profile) {
        try {
          const response = await this.http.patch("/api/auth/profiles/current", {
            profile
          });
          const currentUser = this.tokenManager.getUser();
          if (!this.isServerMode() && currentUser && response.profile !== void 0) {
            this.tokenManager.setUser({
              ...currentUser,
              profile: response.profile
            });
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while updating user profile");
        }
      }
      // ============================================================================
      // Email Verification
      // ============================================================================
      async resendVerificationEmail(request) {
        try {
          const response = await this.http.post("/api/auth/email/send-verification", request, {
            skipAuthRefresh: true
          });
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while sending verification email");
        }
      }
      async verifyEmail(request) {
        try {
          const response = await this.http.post(
            this.isServerMode() ? "/api/auth/email/verify?client_type=mobile" : "/api/auth/email/verify",
            request,
            { credentials: "include", skipAuthRefresh: true }
          );
          this.saveSessionFromResponse(response);
          if (response.refreshToken) {
            this.http.setRefreshToken(response.refreshToken);
          }
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while verifying email");
        }
      }
      // ============================================================================
      // Password Reset
      // ============================================================================
      async sendResetPasswordEmail(request) {
        try {
          const response = await this.http.post("/api/auth/email/send-reset-password", request, {
            skipAuthRefresh: true
          });
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while sending password reset email");
        }
      }
      async exchangeResetPasswordToken(request) {
        try {
          const response = await this.http.post(
            "/api/auth/email/exchange-reset-password-token",
            request,
            { skipAuthRefresh: true }
          );
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while verifying reset code");
        }
      }
      async resetPassword(request) {
        try {
          const response = await this.http.post(
            "/api/auth/email/reset-password",
            request,
            { skipAuthRefresh: true }
          );
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while resetting password");
        }
      }
      // ============================================================================
      // Configuration
      // ============================================================================
      async getPublicAuthConfig() {
        try {
          const response = await this.http.get("/api/auth/public-config", {
            skipAuthRefresh: true
          });
          return { data: response, error: null };
        } catch (error) {
          return wrapError(error, "An unexpected error occurred while fetching auth configuration");
        }
      }
    };
    function createInsForgePostgrestFetch(httpClient) {
      return async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        const urlObj = new URL(url);
        const pathname = urlObj.pathname.slice(1);
        const rpcMatch = pathname.match(/^rpc\/(.+)$/);
        const endpoint = rpcMatch ? `/api/database/rpc/${rpcMatch[1]}` : `/api/database/records/${pathname}`;
        const insforgeUrl = `${httpClient.baseUrl}${endpoint}${urlObj.search}`;
        const headers = new Headers(httpClient.getHeaders());
        new Headers(init?.headers).forEach((value, key) => {
          headers.set(key, value);
        });
        const response = await httpClient.rawFetch(insforgeUrl, {
          ...init,
          headers
        });
        return response;
      };
    }
    var Database = class {
      constructor(httpClient, defaultSchema) {
        this.postgrest = new PostgrestClient("http://dummy", {
          fetch: createInsForgePostgrestFetch(httpClient),
          headers: {},
          ...defaultSchema ? { schema: defaultSchema } : {}
        });
      }
      /**
       * Select a non-default Postgres schema for the chained query. Maps to
       * PostgREST's `Accept-Profile` (reads) / `Content-Profile` (writes) header.
       * The schema must be exposed by the backend.
       *
       * @example
       * const { data } = await client.database
       *   .schema('analytics')
       *   .from('events')
       *   .select('*');
       *
       * @example
       * await client.database.schema('analytics').rpc('rollup', { day: '2026-01-01' });
       */
      schema(schemaName) {
        return this.postgrest.schema(schemaName);
      }
      /**
       * Create a query builder for a table
       *
       * @example
       * // Basic query
       * const { data, error } = await client.database
       *   .from('posts')
       *   .select('*')
       *   .eq('user_id', userId);
       *
       * // With count (Supabase style!)
       * const { data, error, count } = await client.database
       *   .from('posts')
       *   .select('*', { count: 'exact' })
       *   .range(0, 9);
       *
       * // Just get count, no data
       * const { count } = await client.database
       *   .from('posts')
       *   .select('*', { count: 'exact', head: true });
       *
       * // Complex queries with OR
       * const { data } = await client.database
       *   .from('posts')
       *   .select('*, users!inner(*)')
       *   .or('status.eq.active,status.eq.pending');
       *
       * // All features work:
       * - Nested selects
       * - Foreign key expansion
       * - OR/AND/NOT conditions
       * - Count with head
       * - Range pagination
       * - Upserts
       */
      from(table) {
        return this.postgrest.from(table);
      }
      /**
       * Call a PostgreSQL function (RPC)
       *
       * @example
       * // Call a function with parameters
       * const { data, error } = await client.database
       *   .rpc('get_user_stats', { user_id: 123 });
       *
       * // Call a function with no parameters
       * const { data, error } = await client.database
       *   .rpc('get_all_active_users');
       *
       * // With options (head, count, get)
       * const { data, count } = await client.database
       *   .rpc('search_posts', { query: 'hello' }, { count: 'exact' });
       */
      rpc(fn, args, options) {
        return this.postgrest.rpc(fn, args, options);
      }
    };

    // src/modules/storage.ts
    function generateObjectKey(filename) {
      const dotIndex = filename.lastIndexOf(".");
      const hasExt = dotIndex > 0;
      const ext = hasExt ? filename.slice(dotIndex) : "";
      const base = hasExt ? filename.slice(0, dotIndex) : filename;
      const sanitizedBase = base.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 32) || "file";
      const timestamp = Date.now();
      const random = Math.random().toString(36).slice(2, 8);
      return `${sanitizedBase}-${timestamp}-${random}${ext}`;
    }
    var StorageBucket = class {
      constructor(bucketName, http) {
        this.bucketName = bucketName;
        this.http = http;
      }
      /**
       * Upload a file to a specific key.
       * Uses the upload strategy from the backend (direct or presigned).
       * Standard PUT semantics: uploading to an existing key replaces the
       * current object in place.
       * @param path - The object key/path
       * @param file - File or Blob to upload
       */
      async upload(path, file) {
        try {
          const strategyResponse = await this.http.post(
            `/api/storage/buckets/${this.bucketName}/upload-strategy`,
            {
              filename: path,
              contentType: file.type || "application/octet-stream",
              size: file.size
            }
          );
          if (strategyResponse.method === "presigned") {
            return await this.uploadWithPresignedUrl(strategyResponse, file);
          }
          if (strategyResponse.method === "direct") {
            const formData = new FormData();
            formData.append("file", file);
            const response = await this.http.request(
              "PUT",
              `/api/storage/buckets/${this.bucketName}/objects/${encodeURIComponent(path)}`,
              {
                body: formData,
                headers: {
                  // Don't set Content-Type, let browser set multipart boundary
                }
              }
            );
            return { data: response, error: null };
          }
          throw new InsForgeError(
            `Unsupported upload method: ${strategyResponse.method}`,
            500,
            "STORAGE_ERROR"
          );
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("Upload failed", 500, "STORAGE_ERROR")
          };
        }
      }
      /**
       * Upload a file under an automatically generated, collision-free key.
       * The key is derived client-side from the filename (sanitized base +
       * timestamp + random suffix) and uploaded through the standard
       * {@link upload} path, so repeated uploads of the same file never
       * overwrite each other. Reads the filename structurally to avoid assuming
       * a global `File` (which Node 18 does not expose).
       * @param file - File or Blob to upload
       */
      async uploadAuto(file) {
        const filename = "name" in file && typeof file.name === "string" ? file.name : "file";
        return this.upload(generateObjectKey(filename), file);
      }
      /**
       * Internal method to handle presigned URL uploads
       */
      async uploadWithPresignedUrl(strategy, file) {
        try {
          const formData = new FormData();
          if (strategy.fields) {
            Object.entries(strategy.fields).forEach(([key, value]) => {
              formData.append(key, value);
            });
          }
          formData.append("file", file);
          const uploadResponse = await fetch(strategy.uploadUrl, {
            method: "POST",
            body: formData
          });
          if (!uploadResponse.ok) {
            throw new InsForgeError(
              `Upload to storage failed: ${uploadResponse.statusText}`,
              uploadResponse.status,
              "STORAGE_ERROR"
            );
          }
          if (strategy.confirmRequired && strategy.confirmUrl) {
            const confirmResponse = await this.http.post(strategy.confirmUrl, {
              size: file.size,
              contentType: file.type || "application/octet-stream"
            });
            return { data: confirmResponse, error: null };
          }
          return {
            data: {
              key: strategy.key,
              bucket: this.bucketName,
              size: file.size,
              mimeType: file.type || "application/octet-stream",
              uploadedAt: (/* @__PURE__ */ new Date()).toISOString(),
              url: this.getPublicUrl(strategy.key).data.publicUrl
            },
            error: null
          };
        } catch (error) {
          throw error instanceof InsForgeError ? error : new InsForgeError("Presigned upload failed", 500, "STORAGE_ERROR");
        }
      }
      /**
       * Download a file
       * Uses the download strategy from backend (direct or presigned)
       * @param path - The object key/path
       * Returns the file as a Blob
       */
      async download(path) {
        try {
          const encodedKey = encodeURIComponent(path);
          let strategyResponse;
          try {
            strategyResponse = await this.http.get(
              `/api/storage/buckets/${this.bucketName}/download-strategy/objects/${encodedKey}`
            );
          } catch (err) {
            const status = err instanceof InsForgeError ? err.statusCode : void 0;
            if (status === 404 || status === 405) {
              strategyResponse = await this.http.post(
                `/api/storage/buckets/${this.bucketName}/objects/${encodedKey}/download-strategy`,
                {}
              );
            } else {
              throw err;
            }
          }
          const downloadUrl = strategyResponse.url;
          const headers = {};
          if (strategyResponse.method === "direct") {
            Object.assign(headers, this.http.getHeaders());
          }
          const response = await fetch(downloadUrl, {
            method: "GET",
            headers
          });
          if (!response.ok) {
            try {
              const error = await response.json();
              throw InsForgeError.fromApiError(error);
            } catch {
              throw new InsForgeError(
                `Download failed: ${response.statusText}`,
                response.status,
                "STORAGE_ERROR"
              );
            }
          }
          const blob = await response.blob();
          return { data: blob, error: null };
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("Download failed", 500, "STORAGE_ERROR")
          };
        }
      }
      /**
       * Get the public URL for an object in a public bucket.
       *
       * Pure string construction — no network call, no auth. The URL only resolves
       * if the bucket is public; for private objects use {@link createSignedUrl}.
       *
       * @param path - The object key/path
       * @returns `{ data: { publicUrl }, error }` — matches the external SDK pattern,
       *   so `const { data } = getPublicUrl(path)` then `data.publicUrl`.
       */
      getPublicUrl(path) {
        const publicUrl = `${this.http.baseUrl}/api/storage/buckets/${this.bucketName}/objects/${encodeURIComponent(path)}`;
        return { data: { publicUrl }, error: null };
      }
      /**
       * Resolve a download strategy (signed or direct URL) for an object with a
       * caller-supplied TTL. Prefers the canonical GET route and falls back to the
       * legacy POST alias so signed-URL creation still works against older backends
       * that predate the GET route (they return 404/405 for it). A genuine
       * "object not found" (STORAGE_NOT_FOUND) is not retried.
       */
      async requestDownloadStrategy(path, expiresIn) {
        const encoded = encodeURIComponent(path);
        try {
          return await this.http.get(
            `/api/storage/buckets/${this.bucketName}/download-strategy/objects/${encoded}`,
            { params: { expiresIn: expiresIn.toString() } }
          );
        } catch (error) {
          const status = error instanceof InsForgeError ? error.statusCode : void 0;
          const isMissingRoute = (status === 404 || status === 405) && !(error instanceof InsForgeError && error.error === "STORAGE_NOT_FOUND");
          if (!isMissingRoute) {
            throw error;
          }
          return await this.http.post(
            `/api/storage/buckets/${this.bucketName}/objects/${encoded}/download-strategy`,
            { expiresIn }
          );
        }
      }
      /**
       * Create a signed URL for an object.
       *
       * Returns a time-limited, credential-free URL that can be handed directly to
       * a browser (`<img src>`), an email, or a third party — no SDK or session is
       * needed to fetch it. Authorization is enforced when the URL is minted (the
       * caller must be allowed to read the object), so the resulting link is a
       * pre-authorized capability scoped to this one object until it expires.
       *
       * @param path - The object key/path
       * @param expiresIn - Lifetime in seconds (default 3600 = 1h, max 604800 = 7d).
       *   Honored for private buckets; public buckets return their long-lived URL.
       */
      async createSignedUrl(path, expiresIn = 3600) {
        try {
          const strategy = await this.requestDownloadStrategy(path, expiresIn);
          return {
            data: {
              signedUrl: strategy.url,
              expiresAt: strategy.expiresAt ? new Date(strategy.expiresAt).toISOString() : null
            },
            error: null
          };
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("Failed to create signed URL", 500, "STORAGE_ERROR")
          };
        }
      }
      /**
       * Create signed URLs for multiple objects in a single call.
       *
       * Each entry resolves independently: a failure on one key (not found / not
       * permitted) is reported on that entry's `error` without failing the rest.
       *
       * @param paths - The object keys/paths
       * @param expiresIn - Lifetime in seconds (default 3600 = 1h, max 604800 = 7d)
       */
      async createSignedUrls(paths, expiresIn = 3600) {
        try {
          const data = await Promise.all(
            paths.map(async (path) => {
              const { data: signed, error } = await this.createSignedUrl(path, expiresIn);
              return {
                path,
                signedUrl: signed?.signedUrl ?? null,
                error: error ? error.message : null
              };
            })
          );
          return { data, error: null };
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("Failed to create signed URLs", 500, "STORAGE_ERROR")
          };
        }
      }
      /**
       * List objects in the bucket
       * @param prefix - Filter by key prefix
       * @param search - Search in file names
       * @param limit - Maximum number of results (default: 100, max: 1000)
       * @param offset - Number of results to skip
       */
      async list(options) {
        try {
          const params = {};
          if (options?.prefix) {
            params.prefix = options.prefix;
          }
          if (options?.search) {
            params.search = options.search;
          }
          if (options?.limit) {
            params.limit = options.limit.toString();
          }
          if (options?.offset) {
            params.offset = options.offset.toString();
          }
          const response = await this.http.get(
            `/api/storage/buckets/${this.bucketName}/objects`,
            { params }
          );
          return { data: response, error: null };
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("List failed", 500, "STORAGE_ERROR")
          };
        }
      }
      /**
       * Delete one or more files.
       *
       * A string uses the single-object endpoint. An array uses the batch endpoint,
       * which accepts at most 1000 keys and returns one result per key.
       *
       * @param pathOrPaths - One object key/path or an array of object keys/paths
       */
      async remove(pathOrPaths) {
        try {
          const response = Array.isArray(pathOrPaths) ? await this.http.delete(
            `/api/storage/buckets/${this.bucketName}/objects`,
            { body: { keys: pathOrPaths } }
          ) : await this.http.delete(
            `/api/storage/buckets/${this.bucketName}/objects/${encodeURIComponent(pathOrPaths)}`
          );
          return { data: response, error: null };
        } catch (error) {
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError("Delete failed", 500, "STORAGE_ERROR")
          };
        }
      }
    };
    var Storage = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Get a bucket instance for operations
       * @param bucketName - Name of the bucket
       */
      from(bucketName) {
        return new StorageBucket(bucketName, this.http);
      }
    };

    // src/modules/ai.ts
    var AI = class {
      constructor(http) {
        this.http = http;
        this.chat = new Chat(http);
        this.images = new Images(http);
        this.embeddings = new Embeddings(http);
      }
    };
    var Chat = class {
      constructor(http) {
        this.completions = new ChatCompletions(http);
      }
    };
    var ChatCompletions = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Create a chat completion - OpenAI-like response format
       *
       * @example
       * ```typescript
       * // Non-streaming
       * const completion = await client.ai.chat.completions.create({
       *   model: 'gpt-4',
       *   messages: [{ role: 'user', content: 'Hello!' }]
       * });
       * console.log(completion.choices[0].message.content);
       *
       * // With images (OpenAI-compatible format)
       * const response = await client.ai.chat.completions.create({
       *   model: 'gpt-4-vision',
       *   messages: [{
       *     role: 'user',
       *     content: [
       *       { type: 'text', text: 'What is in this image?' },
       *       { type: 'image_url', image_url: { url: 'https://example.com/image.jpg' } }
       *     ]
       *   }]
       * });
       *
       * // With PDF files
       * const pdfResponse = await client.ai.chat.completions.create({
       *   model: 'anthropic/claude-3.5-sonnet',
       *   messages: [{
       *     role: 'user',
       *     content: [
       *       { type: 'text', text: 'Summarize this document' },
       *       { type: 'file', file: { filename: 'doc.pdf', file_data: 'https://example.com/doc.pdf' } }
       *     ]
       *   }],
       *   fileParser: { enabled: true, pdf: { engine: 'mistral-ocr' } }
       * });
       *
       * // With web search
       * const searchResponse = await client.ai.chat.completions.create({
       *   model: 'openai/gpt-4',
       *   messages: [{ role: 'user', content: 'What are the latest news about AI?' }],
       *   webSearch: { enabled: true, maxResults: 5 }
       * });
       * // Access citations from response.choices[0].message.annotations
       *
       * // With thinking/reasoning mode (Anthropic models)
       * const thinkingResponse = await client.ai.chat.completions.create({
       *   model: 'anthropic/claude-3.5-sonnet',
       *   messages: [{ role: 'user', content: 'Solve this complex math problem...' }],
       *   thinking: true
       * });
       *
       * // Streaming - returns async iterable
       * const stream = await client.ai.chat.completions.create({
       *   model: 'gpt-4',
       *   messages: [{ role: 'user', content: 'Tell me a story' }],
       *   stream: true
       * });
       *
       * for await (const chunk of stream) {
       *   if (chunk.choices[0]?.delta?.content) {
       *     process.stdout.write(chunk.choices[0].delta.content);
       *   }
       * }
       * ```
       */
      async create(params) {
        const backendParams = {
          model: params.model,
          messages: params.messages,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          topP: params.topP,
          stream: params.stream,
          // New plugin options
          webSearch: params.webSearch,
          fileParser: params.fileParser,
          thinking: params.thinking,
          // Tool calling options
          tools: params.tools,
          toolChoice: params.toolChoice,
          parallelToolCalls: params.parallelToolCalls
        };
        if (params.stream) {
          const headers = this.http.getHeaders();
          headers["Content-Type"] = "application/json";
          const response2 = await this.http.fetch(`${this.http.baseUrl}/api/ai/chat/completion`, {
            method: "POST",
            headers,
            body: JSON.stringify(backendParams)
          });
          if (!response2.ok) {
            const error = await response2.json();
            throw new Error(error.error || "Stream request failed");
          }
          return this.parseSSEStream(response2, params.model);
        }
        const response = await this.http.post(
          "/api/ai/chat/completion",
          backendParams
        );
        const content = response.text || "";
        return {
          id: `chatcmpl-${Date.now()}`,
          object: "chat.completion",
          created: Math.floor(Date.now() / 1e3),
          model: response.metadata?.model,
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content,
                // Include tool_calls if present (from tool calling)
                ...response.tool_calls?.length && { tool_calls: response.tool_calls },
                // Include annotations if present (from web search or file parsing)
                ...response.annotations?.length && { annotations: response.annotations }
              },
              finish_reason: response.tool_calls?.length ? "tool_calls" : "stop"
            }
          ],
          usage: response.metadata?.usage || {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0
          }
        };
      }
      /**
       * Parse SSE stream into async iterable of OpenAI-like chunks
       */
      async *parseSSEStream(response, model) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const dataStr = line.slice(6).trim();
                if (dataStr) {
                  try {
                    const data = JSON.parse(dataStr);
                    if (data.chunk || data.content) {
                      yield {
                        id: `chatcmpl-${Date.now()}`,
                        object: "chat.completion.chunk",
                        created: Math.floor(Date.now() / 1e3),
                        model,
                        choices: [
                          {
                            index: 0,
                            delta: {
                              content: data.chunk || data.content
                            },
                            finish_reason: null
                          }
                        ]
                      };
                    }
                    if (data.tool_calls?.length) {
                      yield {
                        id: `chatcmpl-${Date.now()}`,
                        object: "chat.completion.chunk",
                        created: Math.floor(Date.now() / 1e3),
                        model,
                        choices: [
                          {
                            index: 0,
                            delta: {
                              tool_calls: data.tool_calls
                            },
                            finish_reason: "tool_calls"
                          }
                        ]
                      };
                    }
                    if (data.done) {
                      reader.releaseLock();
                      return;
                    }
                  } catch {
                    console.warn("Failed to parse SSE data:", dataStr);
                  }
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      }
    };
    var Embeddings = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Create embeddings for text input - OpenAI-like response format
       *
       * @example
       * ```typescript
       * // Single text input
       * const response = await client.ai.embeddings.create({
       *   model: 'openai/text-embedding-3-small',
       *   input: 'Hello world'
       * });
       * console.log(response.data[0].embedding); // number[]
       *
       * // Multiple text inputs
       * const response = await client.ai.embeddings.create({
       *   model: 'openai/text-embedding-3-small',
       *   input: ['Hello world', 'Goodbye world']
       * });
       * response.data.forEach((item, i) => {
       *   console.log(`Embedding ${i}:`, item.embedding.slice(0, 5)); // First 5 dimensions
       * });
       *
       * // With custom dimensions (if supported by model)
       * const response = await client.ai.embeddings.create({
       *   model: 'openai/text-embedding-3-small',
       *   input: 'Hello world',
       *   dimensions: 256
       * });
       *
       * // With base64 encoding format
       * const response = await client.ai.embeddings.create({
       *   model: 'openai/text-embedding-3-small',
       *   input: 'Hello world',
       *   encoding_format: 'base64'
       * });
       * ```
       */
      async create(params) {
        const response = await this.http.post("/api/ai/embeddings", params);
        return {
          object: response.object,
          data: response.data,
          model: response.metadata?.model,
          usage: response.metadata?.usage ? {
            prompt_tokens: response.metadata.usage.promptTokens || 0,
            total_tokens: response.metadata.usage.totalTokens || 0
          } : {
            prompt_tokens: 0,
            total_tokens: 0
          }
        };
      }
    };
    var Images = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Generate images - OpenAI-like response format
       *
       * @example
       * ```typescript
       * // Text-to-image
       * const response = await client.ai.images.generate({
       *   model: 'dall-e-3',
       *   prompt: 'A sunset over mountains',
       * });
       * console.log(response.data[0].b64_json);
       *
       * // Image-to-image (with input images)
       * const response = await client.ai.images.generate({
       *   model: 'stable-diffusion-xl',
       *   prompt: 'Transform this into a watercolor painting',
       *   images: [
       *     { url: 'https://example.com/input.jpg' },
       *     // or base64-encoded Data URI:
       *     { url: 'data:image/jpeg;base64,/9j/4AAQ...' }
       *   ]
       * });
       * ```
       */
      async generate(params) {
        const response = await this.http.post(
          "/api/ai/image/generation",
          params
        );
        let data = [];
        if (response.images && response.images.length > 0) {
          data = response.images.map((img) => ({
            b64_json: img.imageUrl.replace(/^data:image\/\w+;base64,/, ""),
            content: response.text
          }));
        } else if (response.text) {
          data = [{ content: response.text }];
        }
        return {
          created: Math.floor(Date.now() / 1e3),
          data,
          ...response.metadata?.usage && {
            usage: {
              total_tokens: response.metadata.usage.totalTokens || 0,
              input_tokens: response.metadata.usage.promptTokens || 0,
              output_tokens: response.metadata.usage.completionTokens || 0
            }
          }
        };
      }
    };

    // src/modules/functions.ts
    var Functions = class _Functions {
      constructor(http, functionsUrl) {
        this.http = http;
        this.functionsUrl = functionsUrl || _Functions.deriveSubhostingUrl(http.baseUrl);
      }
      /**
       * Derive the subhosting URL from the base URL.
       * Base URL pattern: https://{appKey}.{region}.insforge.app
       * Functions URL:    https://{appKey}.function2.insforge.app
       * Only applies to .insforge.app domains.
       */
      static deriveSubhostingUrl(baseUrl) {
        try {
          const { hostname } = new URL(baseUrl);
          if (!hostname.endsWith(".insforge.app")) {
            return void 0;
          }
          const appKey = hostname.split(".")[0];
          return `https://${appKey}.function2.insforge.app`;
        } catch {
          return void 0;
        }
      }
      /**
       * Build a Request for in-process dispatch. The host is a non-routable
       * placeholder; the router only reads pathname.
       */
      buildInProcessRequest(slug, method, body, callerHeaders) {
        const url = new URL("/" + slug, "http://insforge.local").toString();
        const headers = { ...this.http.getHeaders() };
        const reqBody = serializeBody(method, body, headers);
        Object.assign(headers, callerHeaders);
        return new Request(url, {
          method,
          headers,
          body: reqBody
        });
      }
      /**
       * Invoke an Edge Function.
       *
       * Dispatch order:
       * 1. If `globalThis.__insforge_dispatch__` is present, call it in-process.
       *    This avoids Deno Subhosting's 508 Loop Detected when one bundled
       *    function invokes another inside the same deployment.
       * 2. Otherwise, try the configured subhosting URL.
       * 3. On 404 from subhosting, fall back to the proxy path.
       *
       * @param slug The function slug to invoke
       * @param options Request options
       */
      async invoke(slug, options = {}) {
        const { method = "POST", body, headers = {} } = options;
        const dispatch = globalThis.__insforge_dispatch__;
        const localFunctionsUrl = _Functions.deriveSubhostingUrl(this.http.baseUrl);
        if (typeof dispatch === "function" && !!localFunctionsUrl && this.functionsUrl === localFunctionsUrl) {
          try {
            const req = this.buildInProcessRequest(slug, method, body, headers);
            const res = await dispatch(req);
            const data = await parseResponse(res);
            return { data, error: null };
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              throw error;
            }
            return {
              data: null,
              error: error instanceof InsForgeError ? error : new InsForgeError(
                error instanceof Error ? error.message : "Function invocation failed",
                500,
                "FUNCTION_ERROR"
              )
            };
          }
        }
        if (this.functionsUrl) {
          try {
            const data = await this.http.request(method, `${this.functionsUrl}/${slug}`, {
              body,
              headers
            });
            return { data, error: null };
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              throw error;
            }
            if (error instanceof InsForgeError && error.statusCode === 404) ; else {
              return {
                data: null,
                error: error instanceof InsForgeError ? error : new InsForgeError(
                  error instanceof Error ? error.message : "Function invocation failed",
                  500,
                  "FUNCTION_ERROR"
                )
              };
            }
          }
        }
        try {
          const path = `/functions/${slug}`;
          const data = await this.http.request(method, path, { body, headers });
          return { data, error: null };
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            throw error;
          }
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError(
              error instanceof Error ? error.message : "Function invocation failed",
              500,
              "FUNCTION_ERROR"
            )
          };
        }
      }
    };

    // src/modules/realtime.ts
    var CONNECT_TIMEOUT = 1e4;
    var SUBSCRIBE_TIMEOUT = 1e4;
    var Realtime = class {
      constructor(baseUrl, tokenManager, anonKey, getValidAccessToken = async () => tokenManager.getAccessToken()) {
        this.baseUrl = baseUrl;
        this.tokenManager = tokenManager;
        this.anonKey = anonKey;
        this.getValidAccessToken = getValidAccessToken;
        this.socket = null;
        this.connectPromise = null;
        this.connectionAttempt = null;
        this.nextConnectionAttemptId = 0;
        this.subscriptions = /* @__PURE__ */ new Map();
        this.eventListeners = /* @__PURE__ */ new Map();
        this.tokenManager.onAuthStateChange((event) => {
          if (event !== AuthChangeEvent.TOKEN_REFRESHED) {
            this.reconnectForAuthChange();
          }
        });
      }
      notifyListeners(event, payload) {
        for (const callback of this.eventListeners.get(event) ?? []) {
          try {
            callback(payload);
          } catch (error) {
            console.error(`Error in ${event} callback:`, error);
          }
        }
      }
      async getHandshakeToken() {
        return await this.getValidAccessToken() ?? this.anonKey ?? null;
      }
      connect() {
        if (this.socket?.connected) {
          return Promise.resolve();
        }
        if (this.connectPromise) {
          return this.connectPromise;
        }
        const attemptId = ++this.nextConnectionAttemptId;
        const connection = (async () => {
          const { io } = await Promise.resolve().then(function () { return index; });
          if (attemptId !== this.nextConnectionAttemptId) {
            throw new Error("Connection cancelled");
          }
          await new Promise((resolve, reject) => {
            const socket = io(this.baseUrl, {
              transports: ["websocket"],
              auth: (callback) => {
                void this.getHandshakeToken().then(
                  (token) => callback(token ? { token } : {}),
                  () => callback({})
                );
              }
            });
            this.socket = socket;
            let initialConnection = true;
            let timeoutId = null;
            const clearConnectTimeout = () => {
              if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
              }
            };
            const dispose = () => {
              clearConnectTimeout();
              socket.off("connect", onConnect);
              socket.off("connect_error", onConnectError);
              socket.off("disconnect", onDisconnect);
              socket.off("realtime:error", onRealtimeError);
              socket.offAny(onAny);
              socket.disconnect();
              if (this.socket === socket) {
                this.socket = null;
              }
              if (this.connectionAttempt?.id === attemptId) {
                this.connectionAttempt = null;
              }
            };
            const fail = (error) => {
              if (!initialConnection) {
                return;
              }
              initialConnection = false;
              dispose();
              reject(error);
            };
            const onConnect = () => {
              if (this.socket !== socket) {
                return;
              }
              clearConnectTimeout();
              this.resubscribeChannels();
              this.notifyListeners("connect");
              if (initialConnection) {
                initialConnection = false;
                if (this.connectionAttempt?.id === attemptId) {
                  this.connectionAttempt = null;
                }
                resolve();
              }
            };
            const onConnectError = (error) => {
              clearConnectTimeout();
              this.notifyListeners("connect_error", error);
              if (initialConnection) {
                fail(error);
              }
            };
            const onDisconnect = (reason) => {
              this.handleDisconnect(reason);
            };
            const onRealtimeError = (error) => {
              this.notifyListeners("error", error);
            };
            const onAny = (event, message) => {
              if (event === "realtime:error") {
                return;
              }
              this.applyPresenceEvent(event, message);
              this.notifyListeners(event, message);
            };
            this.connectionAttempt = { id: attemptId, socket, cancel: fail };
            socket.on("connect", onConnect);
            socket.on("connect_error", onConnectError);
            socket.on("disconnect", onDisconnect);
            socket.on("realtime:error", onRealtimeError);
            socket.onAny(onAny);
            timeoutId = setTimeout(
              () => fail(new Error(`Connection timeout after ${CONNECT_TIMEOUT}ms`)),
              CONNECT_TIMEOUT
            );
          });
        })();
        const trackedConnection = connection.finally(() => {
          if (this.connectPromise === trackedConnection) {
            this.connectPromise = null;
          }
        });
        this.connectPromise = trackedConnection;
        return trackedConnection;
      }
      disconnect() {
        this.nextConnectionAttemptId++;
        this.connectionAttempt?.cancel(new Error("Disconnected"));
        this.socket?.disconnect();
        this.socket = null;
        this.connectPromise = null;
        for (const subscription of this.subscriptions.values()) {
          this.settleSubscription(
            subscription,
            {
              ok: false,
              channel: subscription.channel,
              error: { code: "DISCONNECTED", message: "Disconnected" }
            },
            false
          );
        }
        this.subscriptions.clear();
      }
      reconnectForAuthChange() {
        for (const subscription of this.subscriptions.values()) {
          if (subscription.status === "rejected") {
            subscription.status = "pending";
          }
        }
        if (!this.socket) {
          return;
        }
        this.socket.disconnect();
        this.socket.connect();
      }
      handleDisconnect(reason) {
        for (const subscription of this.subscriptions.values()) {
          if (subscription.status === "rejected") {
            continue;
          }
          subscription.status = "pending";
          this.settleSubscription(
            subscription,
            {
              ok: false,
              channel: subscription.channel,
              error: { code: "DISCONNECTED", message: "Connection lost before subscription completed" }
            },
            true
          );
        }
        this.notifyListeners("disconnect", reason);
      }
      resubscribeChannels() {
        for (const [channel, subscription] of this.subscriptions) {
          if (subscription.status === "pending") {
            this.requestSubscription(channel, subscription);
          }
        }
      }
      requestSubscription(channel, subscription) {
        if (subscription.pending) {
          return subscription.pending;
        }
        const socket = this.socket;
        if (!socket?.connected) {
          return Promise.resolve({
            ok: false,
            channel,
            error: { code: "CONNECTION_FAILED", message: "Not connected to realtime server" }
          });
        }
        subscription.status = "pending";
        const epoch = ++subscription.epoch;
        let timeoutId;
        subscription.pending = new Promise((resolve) => {
          subscription.settlePending = (response) => {
            if (timeoutId) {
              clearTimeout(timeoutId);
            }
            subscription.pending = void 0;
            subscription.settlePending = void 0;
            resolve(response);
          };
          timeoutId = setTimeout(() => {
            if (this.subscriptions.get(channel) === subscription && subscription.epoch === epoch) {
              this.settleSubscription(
                subscription,
                {
                  ok: false,
                  channel,
                  error: {
                    code: "SUBSCRIBE_TIMEOUT",
                    message: "Subscription acknowledgement timed out"
                  }
                },
                true
              );
            }
          }, SUBSCRIBE_TIMEOUT);
          socket.emit("realtime:subscribe", { channel }, (response) => {
            if (this.subscriptions.get(channel) !== subscription || subscription.epoch !== epoch) {
              return;
            }
            if (response.ok) {
              subscription.status = "subscribed";
              subscription.members = new Map(
                response.presence.members.map((member) => [member.presenceId, member])
              );
            } else {
              subscription.status = "rejected";
              subscription.members.clear();
            }
            this.settleSubscription(subscription, response, false);
          });
        });
        return subscription.pending;
      }
      settleSubscription(subscription, response, incrementEpoch) {
        if (incrementEpoch) {
          subscription.epoch++;
        }
        subscription.settlePending?.(response);
      }
      applyPresenceEvent(event, message) {
        if (event !== "presence:join" && event !== "presence:leave") {
          return;
        }
        const presenceEvent = message;
        const channel = presenceEvent.meta?.channel;
        const member = presenceEvent.member;
        if (!channel || !member) {
          return;
        }
        const subscription = this.subscriptions.get(channel);
        if (!subscription) {
          return;
        }
        if (event === "presence:join") {
          subscription.members.set(member.presenceId, member);
        } else {
          subscription.members.delete(member.presenceId);
        }
      }
      get isConnected() {
        return this.socket?.connected ?? false;
      }
      get connectionState() {
        if (!this.socket) {
          return "disconnected";
        }
        return this.socket.connected ? "connected" : "connecting";
      }
      get socketId() {
        return this.socket?.id;
      }
      async subscribe(channel) {
        let subscription = this.subscriptions.get(channel);
        if (subscription) {
          if (subscription.pending) {
            return subscription.pending;
          }
          if (subscription.status === "subscribed") {
            return { ok: true, channel, presence: { members: [...subscription.members.values()] } };
          }
        } else {
          subscription = { channel, epoch: 0, status: "pending", members: /* @__PURE__ */ new Map() };
          this.subscriptions.set(channel, subscription);
        }
        if (!this.socket?.connected) {
          try {
            await this.connect();
          } catch (error) {
            if (this.subscriptions.get(channel) === subscription) {
              this.subscriptions.delete(channel);
            }
            const message = error instanceof Error ? error.message : "Connection failed";
            return { ok: false, channel, error: { code: "CONNECTION_FAILED", message } };
          }
        }
        return subscription.pending ?? this.requestSubscription(channel, subscription);
      }
      unsubscribe(channel) {
        const subscription = this.subscriptions.get(channel);
        if (!subscription) {
          return;
        }
        this.subscriptions.delete(channel);
        this.settleSubscription(
          subscription,
          {
            ok: false,
            channel,
            error: { code: "SUBSCRIPTION_CANCELLED", message: "Subscription cancelled" }
          },
          true
        );
        if (this.socket?.connected) {
          this.socket.emit("realtime:unsubscribe", { channel });
        }
      }
      async publish(channel, event, payload) {
        if (!this.socket?.connected) {
          throw new Error("Not connected to realtime server. Call connect() first.");
        }
        this.socket.emit("realtime:publish", { channel, event, payload });
      }
      on(event, callback) {
        const listeners = this.eventListeners.get(event) ?? /* @__PURE__ */ new Set();
        listeners.add(callback);
        this.eventListeners.set(event, listeners);
      }
      off(event, callback) {
        const listeners = this.eventListeners.get(event);
        listeners?.delete(callback);
        if (listeners?.size === 0) {
          this.eventListeners.delete(event);
        }
      }
      once(event, callback) {
        const wrapper = (payload) => {
          this.off(event, wrapper);
          callback(payload);
        };
        this.on(event, wrapper);
      }
      getSubscribedChannels() {
        return [...this.subscriptions.values()].filter((subscription) => subscription.status === "subscribed").map((subscription) => subscription.channel);
      }
      getPresenceState(channel) {
        return [...this.subscriptions.get(channel)?.members.values() ?? []];
      }
    };

    // src/modules/email.ts
    var Emails = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Send a custom HTML email
       * @param options Email options including recipients, subject, and HTML content
       */
      async send(options) {
        try {
          const data = await this.http.post("/api/email/send-raw", options);
          return { data, error: null };
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            throw error;
          }
          return {
            data: null,
            error: error instanceof InsForgeError ? error : new InsForgeError(
              error instanceof Error ? error.message : "Email send failed",
              500,
              "EMAIL_ERROR"
            )
          };
        }
      }
    };

    // src/modules/payments.ts
    function providerEnvironmentPath(provider, environment) {
      return `/api/payments/${provider}/${encodeURIComponent(environment)}`;
    }
    var StripePayments = class {
      constructor(http) {
        this.http = http;
      }
      /**
       * Create a Stripe Checkout Session through the InsForge backend.
       *
       * @example
       * ```typescript
       * const { data, error } = await client.payments.stripe.createCheckoutSession('test', {
       *   mode: 'payment',
       *   lineItems: [{ priceId: 'price_123', quantity: 1 }],
       *   successUrl: `${window.location.origin}/success`,
       *   cancelUrl: `${window.location.origin}/pricing`
       * });
       *
       * if (!error && data.checkoutSession.url) {
       *   window.location.assign(data.checkoutSession.url);
       * }
       * ```
       */
      async createCheckoutSession(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("stripe", environment)}/checkout-sessions`,
            request,
            { idempotent: !!request.idempotencyKey }
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Stripe checkout session creation failed"
          );
        }
      }
      /**
       * Create a Stripe Billing Portal Session for a mapped billing subject.
       */
      async createCustomerPortalSession(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("stripe", environment)}/customer-portal-sessions`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Stripe customer portal session creation failed"
          );
        }
      }
    };
    var RazorpayPayments = class {
      constructor(http) {
        this.http = http;
      }
      async createOrder(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/orders`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(error, "Razorpay order creation failed");
        }
      }
      async verifyOrder(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/orders/verify`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(error, "Razorpay order verification failed");
        }
      }
      async createSubscription(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/subscriptions`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Razorpay subscription creation failed"
          );
        }
      }
      async verifySubscription(environment, request) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/subscriptions/verify`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Razorpay subscription verification failed"
          );
        }
      }
      async cancelSubscription(environment, subscriptionId, request = {}) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/subscriptions/${encodeURIComponent(
          subscriptionId
        )}/cancel`,
            request
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Razorpay subscription cancellation failed"
          );
        }
      }
      async pauseSubscription(environment, subscriptionId) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/subscriptions/${encodeURIComponent(
          subscriptionId
        )}/pause`,
            {}
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Razorpay subscription pause failed"
          );
        }
      }
      async resumeSubscription(environment, subscriptionId) {
        try {
          const data = await this.http.post(
            `${providerEnvironmentPath("razorpay", environment)}/subscriptions/${encodeURIComponent(
          subscriptionId
        )}/resume`,
            {}
          );
          return { data, error: null };
        } catch (error) {
          return wrapError(
            error,
            "Razorpay subscription resume failed"
          );
        }
      }
    };
    var Payments = class {
      constructor(http) {
        this.stripe = new StripePayments(http);
        this.razorpay = new RazorpayPayments(http);
      }
    };

    // src/client.ts
    var InsForgeClient = class {
      constructor(config = {}) {
        const logger = new Logger(config.debug);
        this.tokenManager = new TokenManager();
        this.http = new HttpClient(config, this.tokenManager, logger);
        const accessToken = config.accessToken ?? config.edgeFunctionToken;
        if (accessToken) {
          this.http.setAuthToken(accessToken);
          this.tokenManager.setAccessToken(accessToken);
        }
        this.auth = new Auth(this.http, this.tokenManager, {
          isServerMode: config.isServerMode ?? !!accessToken,
          detectOAuthCallback: config.auth?.detectOAuthCallback
        });
        this.database = new Database(this.http, config.db?.schema);
        this.storage = new Storage(this.http);
        this.ai = new AI(this.http);
        this.functions = new Functions(this.http, config.functionsUrl);
        this.realtime = new Realtime(
          this.http.baseUrl,
          this.tokenManager,
          config.anonKey,
          () => this.http.getValidAccessToken()
        );
        this.emails = new Emails(this.http);
        this.payments = new Payments(this.http);
      }
      /**
       * Get the underlying HTTP client for custom requests
       *
       * @example
       * ```typescript
       * const httpClient = client.getHttpClient();
       * const customData = await httpClient.get('/api/custom-endpoint');
       * ```
       */
      getHttpClient() {
        return this.http;
      }
      /**
       * Set the access token used by every SDK surface. Updates both the HTTP
       * client (database / storage / functions / AI / emails) and the realtime
       * token manager. Pass `null` to sign out. By default a token replacement is
       * treated as a sign-in boundary and reconnects realtime. Pass
       * `AuthChangeEvent.TOKEN_REFRESHED` for a same-identity refresh to preserve a live socket; the
       * refreshed token is then used at the next handshake.
       *
       * Use this when an external auth provider (Better Auth, Clerk, Auth0,
       * WorkOS, Kinde, Stytch, …) issues the JWT and you need to keep the
       * long-lived InsForge client in sync. Without this, you'd have to call
       * `client.getHttpClient().setAuthToken(token)` AND reach into the private
       * realtime token manager separately.
       *
       * @example
       * ```typescript
       * import { AuthChangeEvent } from '@insforge/sdk';
       *
       * // Refresh a third-party-issued JWT periodically
       * const { token } = await fetch('/api/insforge-token').then((r) => r.json());
       * client.setAccessToken(token, AuthChangeEvent.TOKEN_REFRESHED);
       *
       * // Sign-out
       * client.setAccessToken(null);
       * ```
       */
      setAccessToken(token, event = AuthChangeEvent.SIGNED_IN) {
        this.http.setAuthToken(token);
        if (token === null) {
          this.tokenManager.clearSession();
        } else {
          this.tokenManager.setAccessToken(token, event);
        }
      }
      /**
       * Future modules will be added here:
       * - database: Database operations
       * - storage: File storage operations
       * - functions: Serverless functions
       * - tables: Table management
       * - metadata: Backend metadata
       */
    };

    // src/index.ts
    function createClient(config = {}) {
      return new InsForgeClient(config);
    }
    function createAdminClient(config) {
      const { apiKey: rawApiKey, ...clientConfig } = config ?? {};
      const apiKey = rawApiKey?.trim();
      if (!apiKey) {
        throw new Error("Missing apiKey. Pass apiKey to createAdminClient().");
      }
      return new InsForgeClient({
        ...clientConfig,
        accessToken: apiKey,
        isServerMode: true
      });
    }
    var src_default = InsForgeClient;

    const PACKET_TYPES = Object.create(null); // no Map = no polyfill
    PACKET_TYPES["open"] = "0";
    PACKET_TYPES["close"] = "1";
    PACKET_TYPES["ping"] = "2";
    PACKET_TYPES["pong"] = "3";
    PACKET_TYPES["message"] = "4";
    PACKET_TYPES["upgrade"] = "5";
    PACKET_TYPES["noop"] = "6";
    const PACKET_TYPES_REVERSE = Object.create(null);
    Object.keys(PACKET_TYPES).forEach((key) => {
        PACKET_TYPES_REVERSE[PACKET_TYPES[key]] = key;
    });
    const ERROR_PACKET = { type: "error", data: "parser error" };

    const withNativeBlob$1 = typeof Blob === "function" ||
        (typeof Blob !== "undefined" &&
            Object.prototype.toString.call(Blob) === "[object BlobConstructor]");
    const withNativeArrayBuffer$2 = typeof ArrayBuffer === "function";
    // ArrayBuffer.isView method is not defined in IE10
    const isView$1 = (obj) => {
        return typeof ArrayBuffer.isView === "function"
            ? ArrayBuffer.isView(obj)
            : obj && obj.buffer instanceof ArrayBuffer;
    };
    const encodePacket = ({ type, data }, supportsBinary, callback) => {
        if (withNativeBlob$1 && data instanceof Blob) {
            if (supportsBinary) {
                return callback(data);
            }
            else {
                return encodeBlobAsBase64(data, callback);
            }
        }
        else if (withNativeArrayBuffer$2 &&
            (data instanceof ArrayBuffer || isView$1(data))) {
            if (supportsBinary) {
                return callback(data);
            }
            else {
                return encodeBlobAsBase64(new Blob([data]), callback);
            }
        }
        // plain string
        return callback(PACKET_TYPES[type] + (data || ""));
    };
    const encodeBlobAsBase64 = (data, callback) => {
        const fileReader = new FileReader();
        fileReader.onload = function () {
            const content = fileReader.result.split(",")[1];
            callback("b" + (content || ""));
        };
        return fileReader.readAsDataURL(data);
    };
    function toArray(data) {
        if (data instanceof Uint8Array) {
            return data;
        }
        else if (data instanceof ArrayBuffer) {
            return new Uint8Array(data);
        }
        else {
            return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        }
    }
    let TEXT_ENCODER;
    function encodePacketToBinary(packet, callback) {
        if (withNativeBlob$1 && packet.data instanceof Blob) {
            return packet.data.arrayBuffer().then(toArray).then(callback);
        }
        else if (withNativeArrayBuffer$2 &&
            (packet.data instanceof ArrayBuffer || isView$1(packet.data))) {
            return callback(toArray(packet.data));
        }
        encodePacket(packet, false, (encoded) => {
            if (!TEXT_ENCODER) {
                TEXT_ENCODER = new TextEncoder();
            }
            callback(TEXT_ENCODER.encode(encoded));
        });
    }

    // imported from https://github.com/socketio/base64-arraybuffer
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    // Use a lookup table to find the index.
    const lookup$1 = typeof Uint8Array === 'undefined' ? [] : new Uint8Array(256);
    for (let i = 0; i < chars.length; i++) {
        lookup$1[chars.charCodeAt(i)] = i;
    }
    const decode$1 = (base64) => {
        let bufferLength = base64.length * 0.75, len = base64.length, i, p = 0, encoded1, encoded2, encoded3, encoded4;
        if (base64[base64.length - 1] === '=') {
            bufferLength--;
            if (base64[base64.length - 2] === '=') {
                bufferLength--;
            }
        }
        const arraybuffer = new ArrayBuffer(bufferLength), bytes = new Uint8Array(arraybuffer);
        for (i = 0; i < len; i += 4) {
            encoded1 = lookup$1[base64.charCodeAt(i)];
            encoded2 = lookup$1[base64.charCodeAt(i + 1)];
            encoded3 = lookup$1[base64.charCodeAt(i + 2)];
            encoded4 = lookup$1[base64.charCodeAt(i + 3)];
            bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
            bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
            bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
        }
        return arraybuffer;
    };

    const withNativeArrayBuffer$1 = typeof ArrayBuffer === "function";
    const decodePacket = (encodedPacket, binaryType) => {
        if (typeof encodedPacket !== "string") {
            return {
                type: "message",
                data: mapBinary(encodedPacket, binaryType),
            };
        }
        const type = encodedPacket.charAt(0);
        if (type === "b") {
            return {
                type: "message",
                data: decodeBase64Packet(encodedPacket.substring(1), binaryType),
            };
        }
        const packetType = PACKET_TYPES_REVERSE[type];
        if (!packetType) {
            return ERROR_PACKET;
        }
        return encodedPacket.length > 1
            ? {
                type: PACKET_TYPES_REVERSE[type],
                data: encodedPacket.substring(1),
            }
            : {
                type: PACKET_TYPES_REVERSE[type],
            };
    };
    const decodeBase64Packet = (data, binaryType) => {
        if (withNativeArrayBuffer$1) {
            const decoded = decode$1(data);
            return mapBinary(decoded, binaryType);
        }
        else {
            return { base64: true, data }; // fallback for old browsers
        }
    };
    const mapBinary = (data, binaryType) => {
        switch (binaryType) {
            case "blob":
                if (data instanceof Blob) {
                    // from WebSocket + binaryType "blob"
                    return data;
                }
                else {
                    // from HTTP long-polling or WebTransport
                    return new Blob([data]);
                }
            case "arraybuffer":
            default:
                if (data instanceof ArrayBuffer) {
                    // from HTTP long-polling (base64) or WebSocket + binaryType "arraybuffer"
                    return data;
                }
                else {
                    // from WebTransport (Uint8Array)
                    return data.buffer;
                }
        }
    };

    const SEPARATOR = String.fromCharCode(30); // see https://en.wikipedia.org/wiki/Delimiter#ASCII_delimited_text
    const encodePayload = (packets, callback) => {
        // some packets may be added to the array while encoding, so the initial length must be saved
        const length = packets.length;
        const encodedPackets = new Array(length);
        let count = 0;
        packets.forEach((packet, i) => {
            // force base64 encoding for binary packets
            encodePacket(packet, false, (encodedPacket) => {
                encodedPackets[i] = encodedPacket;
                if (++count === length) {
                    callback(encodedPackets.join(SEPARATOR));
                }
            });
        });
    };
    const decodePayload = (encodedPayload, binaryType) => {
        const encodedPackets = encodedPayload.split(SEPARATOR);
        const packets = [];
        for (let i = 0; i < encodedPackets.length; i++) {
            const decodedPacket = decodePacket(encodedPackets[i], binaryType);
            packets.push(decodedPacket);
            if (decodedPacket.type === "error") {
                break;
            }
        }
        return packets;
    };
    function createPacketEncoderStream() {
        return new TransformStream({
            transform(packet, controller) {
                encodePacketToBinary(packet, (encodedPacket) => {
                    const payloadLength = encodedPacket.length;
                    let header;
                    // inspired by the WebSocket format: https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API/Writing_WebSocket_servers#decoding_payload_length
                    if (payloadLength < 126) {
                        header = new Uint8Array(1);
                        new DataView(header.buffer).setUint8(0, payloadLength);
                    }
                    else if (payloadLength < 65536) {
                        header = new Uint8Array(3);
                        const view = new DataView(header.buffer);
                        view.setUint8(0, 126);
                        view.setUint16(1, payloadLength);
                    }
                    else {
                        header = new Uint8Array(9);
                        const view = new DataView(header.buffer);
                        view.setUint8(0, 127);
                        view.setBigUint64(1, BigInt(payloadLength));
                    }
                    // first bit indicates whether the payload is plain text (0) or binary (1)
                    if (packet.data && typeof packet.data !== "string") {
                        header[0] |= 0x80;
                    }
                    controller.enqueue(header);
                    controller.enqueue(encodedPacket);
                });
            },
        });
    }
    let TEXT_DECODER;
    function totalLength(chunks) {
        return chunks.reduce((acc, chunk) => acc + chunk.length, 0);
    }
    function concatChunks(chunks, size) {
        if (chunks[0].length === size) {
            return chunks.shift();
        }
        const buffer = new Uint8Array(size);
        let j = 0;
        for (let i = 0; i < size; i++) {
            buffer[i] = chunks[0][j++];
            if (j === chunks[0].length) {
                chunks.shift();
                j = 0;
            }
        }
        if (chunks.length && j < chunks[0].length) {
            chunks[0] = chunks[0].slice(j);
        }
        return buffer;
    }
    function createPacketDecoderStream(maxPayload, binaryType) {
        if (!TEXT_DECODER) {
            TEXT_DECODER = new TextDecoder();
        }
        const chunks = [];
        let state = 0 /* State.READ_HEADER */;
        let expectedLength = -1;
        let isBinary = false;
        return new TransformStream({
            transform(chunk, controller) {
                chunks.push(chunk);
                while (true) {
                    if (state === 0 /* State.READ_HEADER */) {
                        if (totalLength(chunks) < 1) {
                            break;
                        }
                        const header = concatChunks(chunks, 1);
                        isBinary = (header[0] & 0x80) === 0x80;
                        expectedLength = header[0] & 0x7f;
                        if (expectedLength < 126) {
                            state = 3 /* State.READ_PAYLOAD */;
                        }
                        else if (expectedLength === 126) {
                            state = 1 /* State.READ_EXTENDED_LENGTH_16 */;
                        }
                        else {
                            state = 2 /* State.READ_EXTENDED_LENGTH_64 */;
                        }
                    }
                    else if (state === 1 /* State.READ_EXTENDED_LENGTH_16 */) {
                        if (totalLength(chunks) < 2) {
                            break;
                        }
                        const headerArray = concatChunks(chunks, 2);
                        expectedLength = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length).getUint16(0);
                        state = 3 /* State.READ_PAYLOAD */;
                    }
                    else if (state === 2 /* State.READ_EXTENDED_LENGTH_64 */) {
                        if (totalLength(chunks) < 8) {
                            break;
                        }
                        const headerArray = concatChunks(chunks, 8);
                        const view = new DataView(headerArray.buffer, headerArray.byteOffset, headerArray.length);
                        const n = view.getUint32(0);
                        if (n > Math.pow(2, 53 - 32) - 1) {
                            // the maximum safe integer in JavaScript is 2^53 - 1
                            controller.enqueue(ERROR_PACKET);
                            break;
                        }
                        expectedLength = n * Math.pow(2, 32) + view.getUint32(4);
                        state = 3 /* State.READ_PAYLOAD */;
                    }
                    else {
                        if (totalLength(chunks) < expectedLength) {
                            break;
                        }
                        const data = concatChunks(chunks, expectedLength);
                        controller.enqueue(decodePacket(isBinary ? data : TEXT_DECODER.decode(data), binaryType));
                        state = 0 /* State.READ_HEADER */;
                    }
                    if (expectedLength === 0 || expectedLength > maxPayload) {
                        controller.enqueue(ERROR_PACKET);
                        break;
                    }
                }
            },
        });
    }
    const protocol = 4;

    /**
     * Initialize a new `Emitter`.
     *
     * @api public
     */

    function Emitter(obj) {
      if (obj) return mixin(obj);
    }

    /**
     * Mixin the emitter properties.
     *
     * @param {Object} obj
     * @return {Object}
     * @api private
     */

    function mixin(obj) {
      for (var key in Emitter.prototype) {
        obj[key] = Emitter.prototype[key];
      }
      return obj;
    }

    /**
     * Listen on the given `event` with `fn`.
     *
     * @param {String} event
     * @param {Function} fn
     * @return {Emitter}
     * @api public
     */

    Emitter.prototype.on =
    Emitter.prototype.addEventListener = function(event, fn){
      this._callbacks = this._callbacks || {};
      (this._callbacks['$' + event] = this._callbacks['$' + event] || [])
        .push(fn);
      return this;
    };

    /**
     * Adds an `event` listener that will be invoked a single
     * time then automatically removed.
     *
     * @param {String} event
     * @param {Function} fn
     * @return {Emitter}
     * @api public
     */

    Emitter.prototype.once = function(event, fn){
      function on() {
        this.off(event, on);
        fn.apply(this, arguments);
      }

      on.fn = fn;
      this.on(event, on);
      return this;
    };

    /**
     * Remove the given callback for `event` or all
     * registered callbacks.
     *
     * @param {String} event
     * @param {Function} fn
     * @return {Emitter}
     * @api public
     */

    Emitter.prototype.off =
    Emitter.prototype.removeListener =
    Emitter.prototype.removeAllListeners =
    Emitter.prototype.removeEventListener = function(event, fn){
      this._callbacks = this._callbacks || {};

      // all
      if (0 == arguments.length) {
        this._callbacks = {};
        return this;
      }

      // specific event
      var callbacks = this._callbacks['$' + event];
      if (!callbacks) return this;

      // remove all handlers
      if (1 == arguments.length) {
        delete this._callbacks['$' + event];
        return this;
      }

      // remove specific handler
      var cb;
      for (var i = 0; i < callbacks.length; i++) {
        cb = callbacks[i];
        if (cb === fn || cb.fn === fn) {
          callbacks.splice(i, 1);
          break;
        }
      }

      // Remove event specific arrays for event types that no
      // one is subscribed for to avoid memory leak.
      if (callbacks.length === 0) {
        delete this._callbacks['$' + event];
      }

      return this;
    };

    /**
     * Emit `event` with the given args.
     *
     * @param {String} event
     * @param {Mixed} ...
     * @return {Emitter}
     */

    Emitter.prototype.emit = function(event){
      this._callbacks = this._callbacks || {};

      var args = new Array(arguments.length - 1)
        , callbacks = this._callbacks['$' + event];

      for (var i = 1; i < arguments.length; i++) {
        args[i - 1] = arguments[i];
      }

      if (callbacks) {
        callbacks = callbacks.slice(0);
        for (var i = 0, len = callbacks.length; i < len; ++i) {
          callbacks[i].apply(this, args);
        }
      }

      return this;
    };

    // alias used for reserved events (protected method)
    Emitter.prototype.emitReserved = Emitter.prototype.emit;

    /**
     * Return array of callbacks for `event`.
     *
     * @param {String} event
     * @return {Array}
     * @api public
     */

    Emitter.prototype.listeners = function(event){
      this._callbacks = this._callbacks || {};
      return this._callbacks['$' + event] || [];
    };

    /**
     * Check if this emitter has `event` handlers.
     *
     * @param {String} event
     * @return {Boolean}
     * @api public
     */

    Emitter.prototype.hasListeners = function(event){
      return !! this.listeners(event).length;
    };

    const nextTick = (() => {
        const isPromiseAvailable = typeof Promise === "function" && typeof Promise.resolve === "function";
        if (isPromiseAvailable) {
            return (cb) => Promise.resolve().then(cb);
        }
        else {
            return (cb, setTimeoutFn) => setTimeoutFn(cb, 0);
        }
    })();
    const globalThisShim = (() => {
        if (typeof self !== "undefined") {
            return self;
        }
        else if (typeof window !== "undefined") {
            return window;
        }
        else {
            return Function("return this")();
        }
    })();
    const defaultBinaryType = "arraybuffer";
    function createCookieJar() { }

    function pick(obj, ...attr) {
        return attr.reduce((acc, k) => {
            if (obj.hasOwnProperty(k)) {
                acc[k] = obj[k];
            }
            return acc;
        }, {});
    }
    // Keep a reference to the real timeout functions so they can be used when overridden
    const NATIVE_SET_TIMEOUT = globalThisShim.setTimeout;
    const NATIVE_CLEAR_TIMEOUT = globalThisShim.clearTimeout;
    function installTimerFunctions(obj, opts) {
        if (opts.useNativeTimers) {
            obj.setTimeoutFn = NATIVE_SET_TIMEOUT.bind(globalThisShim);
            obj.clearTimeoutFn = NATIVE_CLEAR_TIMEOUT.bind(globalThisShim);
        }
        else {
            obj.setTimeoutFn = globalThisShim.setTimeout.bind(globalThisShim);
            obj.clearTimeoutFn = globalThisShim.clearTimeout.bind(globalThisShim);
        }
    }
    // base64 encoded buffers are about 33% bigger (https://en.wikipedia.org/wiki/Base64)
    const BASE64_OVERHEAD = 1.33;
    // we could also have used `new Blob([obj]).size`, but it isn't supported in IE9
    function byteLength(obj) {
        if (typeof obj === "string") {
            return utf8Length(obj);
        }
        // arraybuffer or blob
        return Math.ceil((obj.byteLength || obj.size) * BASE64_OVERHEAD);
    }
    function utf8Length(str) {
        let c = 0, length = 0;
        for (let i = 0, l = str.length; i < l; i++) {
            c = str.charCodeAt(i);
            if (c < 0x80) {
                length += 1;
            }
            else if (c < 0x800) {
                length += 2;
            }
            else if (c < 0xd800 || c >= 0xe000) {
                length += 3;
            }
            else {
                i++;
                length += 4;
            }
        }
        return length;
    }
    /**
     * Generates a random 8-characters string.
     */
    function randomString() {
        return (Date.now().toString(36).substring(3) +
            Math.random().toString(36).substring(2, 5));
    }

    // imported from https://github.com/galkn/querystring
    /**
     * Compiles a querystring
     * Returns string representation of the object
     *
     * @param {Object}
     * @api private
     */
    function encode(obj) {
        let str = '';
        for (let i in obj) {
            if (obj.hasOwnProperty(i)) {
                if (str.length)
                    str += '&';
                str += encodeURIComponent(i) + '=' + encodeURIComponent(obj[i]);
            }
        }
        return str;
    }
    /**
     * Parses a simple querystring into an object
     *
     * @param {String} qs
     * @api private
     */
    function decode(qs) {
        let qry = {};
        let pairs = qs.split('&');
        for (let i = 0, l = pairs.length; i < l; i++) {
            let pair = pairs[i].split('=');
            qry[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1]);
        }
        return qry;
    }

    class TransportError extends Error {
        constructor(reason, description, context) {
            super(reason);
            this.description = description;
            this.context = context;
            this.type = "TransportError";
        }
    }
    class Transport extends Emitter {
        /**
         * Transport abstract constructor.
         *
         * @param {Object} opts - options
         * @protected
         */
        constructor(opts) {
            super();
            this.writable = false;
            installTimerFunctions(this, opts);
            this.opts = opts;
            this.query = opts.query;
            this.socket = opts.socket;
            this.supportsBinary = !opts.forceBase64;
        }
        /**
         * Emits an error.
         *
         * @param {String} reason
         * @param description
         * @param context - the error context
         * @return {Transport} for chaining
         * @protected
         */
        onError(reason, description, context) {
            super.emitReserved("error", new TransportError(reason, description, context));
            return this;
        }
        /**
         * Opens the transport.
         */
        open() {
            this.readyState = "opening";
            this.doOpen();
            return this;
        }
        /**
         * Closes the transport.
         */
        close() {
            if (this.readyState === "opening" || this.readyState === "open") {
                this.doClose();
                this.onClose();
            }
            return this;
        }
        /**
         * Sends multiple packets.
         *
         * @param {Array} packets
         */
        send(packets) {
            if (this.readyState === "open") {
                this.write(packets);
            }
        }
        /**
         * Called upon open
         *
         * @protected
         */
        onOpen() {
            this.readyState = "open";
            this.writable = true;
            super.emitReserved("open");
        }
        /**
         * Called with data.
         *
         * @param {String} data
         * @protected
         */
        onData(data) {
            const packet = decodePacket(data, this.socket.binaryType);
            this.onPacket(packet);
        }
        /**
         * Called with a decoded packet.
         *
         * @protected
         */
        onPacket(packet) {
            super.emitReserved("packet", packet);
        }
        /**
         * Called upon close.
         *
         * @protected
         */
        onClose(details) {
            this.readyState = "closed";
            super.emitReserved("close", details);
        }
        /**
         * Pauses the transport, in order not to lose packets during an upgrade.
         *
         * @param onPause
         */
        pause(onPause) { }
        createUri(schema, query = {}) {
            return (schema +
                "://" +
                this._hostname() +
                this._port() +
                this.opts.path +
                this._query(query));
        }
        _hostname() {
            const hostname = this.opts.hostname;
            return hostname.indexOf(":") === -1 ? hostname : "[" + hostname + "]";
        }
        _port() {
            if (this.opts.port &&
                ((this.opts.secure && Number(this.opts.port) !== 443) ||
                    (!this.opts.secure && Number(this.opts.port) !== 80))) {
                return ":" + this.opts.port;
            }
            else {
                return "";
            }
        }
        _query(query) {
            const encodedQuery = encode(query);
            return encodedQuery.length ? "?" + encodedQuery : "";
        }
    }

    class Polling extends Transport {
        constructor() {
            super(...arguments);
            this._polling = false;
        }
        get name() {
            return "polling";
        }
        /**
         * Opens the socket (triggers polling). We write a PING message to determine
         * when the transport is open.
         *
         * @protected
         */
        doOpen() {
            this._poll();
        }
        /**
         * Pauses polling.
         *
         * @param {Function} onPause - callback upon buffers are flushed and transport is paused
         * @package
         */
        pause(onPause) {
            this.readyState = "pausing";
            const pause = () => {
                this.readyState = "paused";
                onPause();
            };
            if (this._polling || !this.writable) {
                let total = 0;
                if (this._polling) {
                    total++;
                    this.once("pollComplete", function () {
                        --total || pause();
                    });
                }
                if (!this.writable) {
                    total++;
                    this.once("drain", function () {
                        --total || pause();
                    });
                }
            }
            else {
                pause();
            }
        }
        /**
         * Starts polling cycle.
         *
         * @private
         */
        _poll() {
            this._polling = true;
            this.doPoll();
            this.emitReserved("poll");
        }
        /**
         * Overloads onData to detect payloads.
         *
         * @protected
         */
        onData(data) {
            const callback = (packet) => {
                // if its the first message we consider the transport open
                if ("opening" === this.readyState && packet.type === "open") {
                    this.onOpen();
                }
                // if its a close packet, we close the ongoing requests
                if ("close" === packet.type) {
                    this.onClose({ description: "transport closed by the server" });
                    return false;
                }
                // otherwise bypass onData and handle the message
                this.onPacket(packet);
            };
            // decode payload
            decodePayload(data, this.socket.binaryType).forEach(callback);
            // if an event did not trigger closing
            if ("closed" !== this.readyState) {
                // if we got data we're not polling
                this._polling = false;
                this.emitReserved("pollComplete");
                if ("open" === this.readyState) {
                    this._poll();
                }
            }
        }
        /**
         * For polling, send a close packet.
         *
         * @protected
         */
        doClose() {
            const close = () => {
                this.write([{ type: "close" }]);
            };
            if ("open" === this.readyState) {
                close();
            }
            else {
                // in case we're trying to close while
                // handshaking is in progress (GH-164)
                this.once("open", close);
            }
        }
        /**
         * Writes a packets payload.
         *
         * @param {Array} packets - data packets
         * @protected
         */
        write(packets) {
            this.writable = false;
            encodePayload(packets, (data) => {
                this.doWrite(data, () => {
                    this.writable = true;
                    this.emitReserved("drain");
                });
            });
        }
        /**
         * Generates uri for connection.
         *
         * @private
         */
        uri() {
            const schema = this.opts.secure ? "https" : "http";
            const query = this.query || {};
            // cache busting is forced
            if (false !== this.opts.timestampRequests) {
                query[this.opts.timestampParam] = randomString();
            }
            if (!this.supportsBinary && !query.sid) {
                query.b64 = 1;
            }
            return this.createUri(schema, query);
        }
    }

    // imported from https://github.com/component/has-cors
    let value = false;
    try {
        value = typeof XMLHttpRequest !== 'undefined' &&
            'withCredentials' in new XMLHttpRequest();
    }
    catch (err) {
        // if XMLHttp support is disabled in IE then it will throw
        // when trying to create
    }
    const hasCORS = value;

    function empty() { }
    class BaseXHR extends Polling {
        /**
         * XHR Polling constructor.
         *
         * @param {Object} opts
         * @package
         */
        constructor(opts) {
            super(opts);
            if (typeof location !== "undefined") {
                const isSSL = "https:" === location.protocol;
                let port = location.port;
                // some user agents have empty `location.port`
                if (!port) {
                    port = isSSL ? "443" : "80";
                }
                this.xd =
                    (typeof location !== "undefined" &&
                        opts.hostname !== location.hostname) ||
                        port !== opts.port;
            }
        }
        /**
         * Sends data.
         *
         * @param {String} data - data to send.
         * @param {Function} fn - called upon flush.
         * @private
         */
        doWrite(data, fn) {
            const req = this.request({
                method: "POST",
                data: data,
            });
            req.on("success", fn);
            req.on("error", (xhrStatus, context) => {
                this.onError("xhr post error", xhrStatus, context);
            });
        }
        /**
         * Starts a poll cycle.
         *
         * @private
         */
        doPoll() {
            const req = this.request();
            req.on("data", this.onData.bind(this));
            req.on("error", (xhrStatus, context) => {
                this.onError("xhr poll error", xhrStatus, context);
            });
            this.pollXhr = req;
        }
    }
    let Request$1 = class Request extends Emitter {
        /**
         * Request constructor
         *
         * @param {Object} options
         * @package
         */
        constructor(createRequest, uri, opts) {
            super();
            this.createRequest = createRequest;
            installTimerFunctions(this, opts);
            this._opts = opts;
            this._method = opts.method || "GET";
            this._uri = uri;
            this._data = undefined !== opts.data ? opts.data : null;
            this._create();
        }
        /**
         * Creates the XHR object and sends the request.
         *
         * @private
         */
        _create() {
            var _a;
            const opts = pick(this._opts, "agent", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "autoUnref");
            opts.xdomain = !!this._opts.xd;
            const xhr = (this._xhr = this.createRequest(opts));
            try {
                xhr.open(this._method, this._uri, true);
                try {
                    if (this._opts.extraHeaders) {
                        // @ts-ignore
                        xhr.setDisableHeaderCheck && xhr.setDisableHeaderCheck(true);
                        for (let i in this._opts.extraHeaders) {
                            if (this._opts.extraHeaders.hasOwnProperty(i)) {
                                xhr.setRequestHeader(i, this._opts.extraHeaders[i]);
                            }
                        }
                    }
                }
                catch (e) { }
                if ("POST" === this._method) {
                    try {
                        xhr.setRequestHeader("Content-type", "text/plain;charset=UTF-8");
                    }
                    catch (e) { }
                }
                try {
                    xhr.setRequestHeader("Accept", "*/*");
                }
                catch (e) { }
                (_a = this._opts.cookieJar) === null || _a === void 0 ? void 0 : _a.addCookies(xhr);
                // ie6 check
                if ("withCredentials" in xhr) {
                    xhr.withCredentials = this._opts.withCredentials;
                }
                if (this._opts.requestTimeout) {
                    xhr.timeout = this._opts.requestTimeout;
                }
                xhr.onreadystatechange = () => {
                    var _a;
                    if (xhr.readyState === 3) {
                        (_a = this._opts.cookieJar) === null || _a === void 0 ? void 0 : _a.parseCookies(
                        // @ts-ignore
                        xhr.getResponseHeader("set-cookie"));
                    }
                    if (4 !== xhr.readyState)
                        return;
                    if (200 === xhr.status || 1223 === xhr.status) {
                        this._onLoad();
                    }
                    else {
                        // make sure the `error` event handler that's user-set
                        // does not throw in the same tick and gets caught here
                        this.setTimeoutFn(() => {
                            this._onError(typeof xhr.status === "number" ? xhr.status : 0);
                        }, 0);
                    }
                };
                xhr.send(this._data);
            }
            catch (e) {
                // Need to defer since .create() is called directly from the constructor
                // and thus the 'error' event can only be only bound *after* this exception
                // occurs.  Therefore, also, we cannot throw here at all.
                this.setTimeoutFn(() => {
                    this._onError(e);
                }, 0);
                return;
            }
            if (typeof document !== "undefined") {
                this._index = Request.requestsCount++;
                Request.requests[this._index] = this;
            }
        }
        /**
         * Called upon error.
         *
         * @private
         */
        _onError(err) {
            this.emitReserved("error", err, this._xhr);
            this._cleanup(true);
        }
        /**
         * Cleans up house.
         *
         * @private
         */
        _cleanup(fromError) {
            if ("undefined" === typeof this._xhr || null === this._xhr) {
                return;
            }
            this._xhr.onreadystatechange = empty;
            if (fromError) {
                try {
                    this._xhr.abort();
                }
                catch (e) { }
            }
            if (typeof document !== "undefined") {
                delete Request.requests[this._index];
            }
            this._xhr = null;
        }
        /**
         * Called upon load.
         *
         * @private
         */
        _onLoad() {
            const data = this._xhr.responseText;
            if (data !== null) {
                this.emitReserved("data", data);
                this.emitReserved("success");
                this._cleanup();
            }
        }
        /**
         * Aborts the request.
         *
         * @package
         */
        abort() {
            this._cleanup();
        }
    };
    Request$1.requestsCount = 0;
    Request$1.requests = {};
    /**
     * Aborts pending requests when unloading the window. This is needed to prevent
     * memory leaks (e.g. when using IE) and to ensure that no spurious error is
     * emitted.
     */
    if (typeof document !== "undefined") {
        // @ts-ignore
        if (typeof attachEvent === "function") {
            // @ts-ignore
            attachEvent("onunload", unloadHandler);
        }
        else if (typeof addEventListener === "function") {
            const terminationEvent = "onpagehide" in globalThisShim ? "pagehide" : "unload";
            addEventListener(terminationEvent, unloadHandler, false);
        }
    }
    function unloadHandler() {
        for (let i in Request$1.requests) {
            if (Request$1.requests.hasOwnProperty(i)) {
                Request$1.requests[i].abort();
            }
        }
    }
    const hasXHR2 = (function () {
        const xhr = newRequest({
            xdomain: false,
        });
        return xhr && xhr.responseType !== null;
    })();
    /**
     * HTTP long-polling based on the built-in `XMLHttpRequest` object.
     *
     * Usage: browser
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest
     */
    class XHR extends BaseXHR {
        constructor(opts) {
            super(opts);
            const forceBase64 = opts && opts.forceBase64;
            this.supportsBinary = hasXHR2 && !forceBase64;
        }
        request(opts = {}) {
            Object.assign(opts, { xd: this.xd }, this.opts);
            return new Request$1(newRequest, this.uri(), opts);
        }
    }
    function newRequest(opts) {
        const xdomain = opts.xdomain;
        // XMLHttpRequest can be disabled on IE
        try {
            if ("undefined" !== typeof XMLHttpRequest && (!xdomain || hasCORS)) {
                return new XMLHttpRequest();
            }
        }
        catch (e) { }
        if (!xdomain) {
            try {
                return new globalThisShim[["Active"].concat("Object").join("X")]("Microsoft.XMLHTTP");
            }
            catch (e) { }
        }
    }

    // detect ReactNative environment
    const isReactNative = typeof navigator !== "undefined" &&
        typeof navigator.product === "string" &&
        navigator.product.toLowerCase() === "reactnative";
    class BaseWS extends Transport {
        get name() {
            return "websocket";
        }
        doOpen() {
            const uri = this.uri();
            const protocols = this.opts.protocols;
            // React Native only supports the 'headers' option, and will print a warning if anything else is passed
            const opts = isReactNative
                ? {}
                : pick(this.opts, "agent", "perMessageDeflate", "pfx", "key", "passphrase", "cert", "ca", "ciphers", "rejectUnauthorized", "localAddress", "protocolVersion", "origin", "maxPayload", "family", "checkServerIdentity");
            if (this.opts.extraHeaders) {
                opts.headers = this.opts.extraHeaders;
            }
            try {
                this.ws = this.createSocket(uri, protocols, opts);
            }
            catch (err) {
                return this.emitReserved("error", err);
            }
            this.ws.binaryType = this.socket.binaryType;
            this.addEventListeners();
        }
        /**
         * Adds event listeners to the socket
         *
         * @private
         */
        addEventListeners() {
            this.ws.onopen = () => {
                if (this.opts.autoUnref) {
                    this.ws._socket.unref();
                }
                this.onOpen();
            };
            this.ws.onclose = (closeEvent) => this.onClose({
                description: "websocket connection closed",
                context: closeEvent,
            });
            this.ws.onmessage = (ev) => this.onData(ev.data);
            this.ws.onerror = (e) => this.onError("websocket error", e);
        }
        write(packets) {
            this.writable = false;
            // encodePacket efficient as it uses WS framing
            // no need for encodePayload
            for (let i = 0; i < packets.length; i++) {
                const packet = packets[i];
                const lastPacket = i === packets.length - 1;
                encodePacket(packet, this.supportsBinary, (data) => {
                    // Sometimes the websocket has already been closed but the browser didn't
                    // have a chance of informing us about it yet, in that case send will
                    // throw an error
                    try {
                        this.doWrite(packet, data);
                    }
                    catch (e) {
                    }
                    if (lastPacket) {
                        // fake drain
                        // defer to next tick to allow Socket to clear writeBuffer
                        nextTick(() => {
                            this.writable = true;
                            this.emitReserved("drain");
                        }, this.setTimeoutFn);
                    }
                });
            }
        }
        doClose() {
            if (typeof this.ws !== "undefined") {
                this.ws.onerror = () => { };
                this.ws.close();
                this.ws = null;
            }
        }
        /**
         * Generates uri for connection.
         *
         * @private
         */
        uri() {
            const schema = this.opts.secure ? "wss" : "ws";
            const query = this.query || {};
            // append timestamp to URI
            if (this.opts.timestampRequests) {
                query[this.opts.timestampParam] = randomString();
            }
            // communicate binary support capabilities
            if (!this.supportsBinary) {
                query.b64 = 1;
            }
            return this.createUri(schema, query);
        }
    }
    const WebSocketCtor = globalThisShim.WebSocket || globalThisShim.MozWebSocket;
    /**
     * WebSocket transport based on the built-in `WebSocket` object.
     *
     * Usage: browser, Node.js (since v21), Deno, Bun
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket
     * @see https://caniuse.com/mdn-api_websocket
     * @see https://nodejs.org/api/globals.html#websocket
     */
    class WS extends BaseWS {
        createSocket(uri, protocols, opts) {
            return !isReactNative
                ? protocols
                    ? new WebSocketCtor(uri, protocols)
                    : new WebSocketCtor(uri)
                : new WebSocketCtor(uri, protocols, opts);
        }
        doWrite(_packet, data) {
            this.ws.send(data);
        }
    }

    /**
     * WebTransport transport based on the built-in `WebTransport` object.
     *
     * Usage: browser, Node.js (with the `@fails-components/webtransport` package)
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/WebTransport
     * @see https://caniuse.com/webtransport
     */
    class WT extends Transport {
        get name() {
            return "webtransport";
        }
        doOpen() {
            try {
                // @ts-ignore
                this._transport = new WebTransport(this.createUri("https"), this.opts.transportOptions[this.name]);
            }
            catch (err) {
                return this.emitReserved("error", err);
            }
            this._transport.closed
                .then(() => {
                this.onClose();
            })
                .catch((err) => {
                this.onError("webtransport error", err);
            });
            // note: we could have used async/await, but that would require some additional polyfills
            this._transport.ready.then(() => {
                this._transport.createBidirectionalStream().then((stream) => {
                    const decoderStream = createPacketDecoderStream(Number.MAX_SAFE_INTEGER, this.socket.binaryType);
                    const reader = stream.readable.pipeThrough(decoderStream).getReader();
                    const encoderStream = createPacketEncoderStream();
                    encoderStream.readable.pipeTo(stream.writable);
                    this._writer = encoderStream.writable.getWriter();
                    const read = () => {
                        reader
                            .read()
                            .then(({ done, value }) => {
                            if (done) {
                                return;
                            }
                            this.onPacket(value);
                            read();
                        })
                            .catch((err) => {
                        });
                    };
                    read();
                    const packet = { type: "open" };
                    if (this.query.sid) {
                        packet.data = `{"sid":"${this.query.sid}"}`;
                    }
                    this._writer.write(packet).then(() => this.onOpen());
                });
            });
        }
        write(packets) {
            this.writable = false;
            for (let i = 0; i < packets.length; i++) {
                const packet = packets[i];
                const lastPacket = i === packets.length - 1;
                this._writer.write(packet).then(() => {
                    if (lastPacket) {
                        nextTick(() => {
                            this.writable = true;
                            this.emitReserved("drain");
                        }, this.setTimeoutFn);
                    }
                });
            }
        }
        doClose() {
            var _a;
            (_a = this._transport) === null || _a === void 0 ? void 0 : _a.close();
        }
    }

    const transports = {
        websocket: WS,
        webtransport: WT,
        polling: XHR,
    };

    // imported from https://github.com/galkn/parseuri
    /**
     * Parses a URI
     *
     * Note: we could also have used the built-in URL object, but it isn't supported on all platforms.
     *
     * See:
     * - https://developer.mozilla.org/en-US/docs/Web/API/URL
     * - https://caniuse.com/url
     * - https://www.rfc-editor.org/rfc/rfc3986#appendix-B
     *
     * History of the parse() method:
     * - first commit: https://github.com/socketio/socket.io-client/commit/4ee1d5d94b3906a9c052b459f1a818b15f38f91c
     * - export into its own module: https://github.com/socketio/engine.io-client/commit/de2c561e4564efeb78f1bdb1ba39ef81b2822cb3
     * - reimport: https://github.com/socketio/engine.io-client/commit/df32277c3f6d622eec5ed09f493cae3f3391d242
     *
     * @author Steven Levithan <stevenlevithan.com> (MIT license)
     * @api private
     */
    const re = /^(?:(?![^:@\/?#]+:[^:@\/]*@)(http|https|ws|wss):\/\/)?((?:(([^:@\/?#]*)(?::([^:@\/?#]*))?)?@)?((?:[a-f0-9]{0,4}:){2,7}[a-f0-9]{0,4}|[^:\/?#]*)(?::(\d*))?)(((\/(?:[^?#](?![^?#\/]*\.[^?#\/.]+(?:[?#]|$)))*\/?)?([^?#\/]*))(?:\?([^#]*))?(?:#(.*))?)/;
    const parts = [
        'source', 'protocol', 'authority', 'userInfo', 'user', 'password', 'host', 'port', 'relative', 'path', 'directory', 'file', 'query', 'anchor'
    ];
    function parse(str) {
        if (str.length > 8000) {
            throw "URI too long";
        }
        const src = str, b = str.indexOf('['), e = str.indexOf(']');
        if (b != -1 && e != -1) {
            str = str.substring(0, b) + str.substring(b, e).replace(/:/g, ';') + str.substring(e, str.length);
        }
        let m = re.exec(str || ''), uri = {}, i = 14;
        while (i--) {
            uri[parts[i]] = m[i] || '';
        }
        if (b != -1 && e != -1) {
            uri.source = src;
            uri.host = uri.host.substring(1, uri.host.length - 1).replace(/;/g, ':');
            uri.authority = uri.authority.replace('[', '').replace(']', '').replace(/;/g, ':');
            uri.ipv6uri = true;
        }
        uri.pathNames = pathNames(uri, uri['path']);
        uri.queryKey = queryKey(uri, uri['query']);
        return uri;
    }
    function pathNames(obj, path) {
        const regx = /\/{2,9}/g, names = path.replace(regx, "/").split("/");
        if (path.slice(0, 1) == '/' || path.length === 0) {
            names.splice(0, 1);
        }
        if (path.slice(-1) == '/') {
            names.splice(names.length - 1, 1);
        }
        return names;
    }
    function queryKey(uri, query) {
        const data = {};
        query.replace(/(?:^|&)([^&=]*)=?([^&]*)/g, function ($0, $1, $2) {
            if ($1) {
                data[$1] = $2;
            }
        });
        return data;
    }

    const withEventListeners = typeof addEventListener === "function" &&
        typeof removeEventListener === "function";
    const OFFLINE_EVENT_LISTENERS = [];
    if (withEventListeners) {
        // within a ServiceWorker, any event handler for the 'offline' event must be added on the initial evaluation of the
        // script, so we create one single event listener here which will forward the event to the socket instances
        addEventListener("offline", () => {
            OFFLINE_EVENT_LISTENERS.forEach((listener) => listener());
        }, false);
    }
    /**
     * This class provides a WebSocket-like interface to connect to an Engine.IO server. The connection will be established
     * with one of the available low-level transports, like HTTP long-polling, WebSocket or WebTransport.
     *
     * This class comes without upgrade mechanism, which means that it will keep the first low-level transport that
     * successfully establishes the connection.
     *
     * In order to allow tree-shaking, there are no transports included, that's why the `transports` option is mandatory.
     *
     * @example
     * import { SocketWithoutUpgrade, WebSocket } from "engine.io-client";
     *
     * const socket = new SocketWithoutUpgrade({
     *   transports: [WebSocket]
     * });
     *
     * socket.on("open", () => {
     *   socket.send("hello");
     * });
     *
     * @see SocketWithUpgrade
     * @see Socket
     */
    class SocketWithoutUpgrade extends Emitter {
        /**
         * Socket constructor.
         *
         * @param {String|Object} uri - uri or options
         * @param {Object} opts - options
         */
        constructor(uri, opts) {
            super();
            this.binaryType = defaultBinaryType;
            this.writeBuffer = [];
            this._prevBufferLen = 0;
            this._pingInterval = -1;
            this._pingTimeout = -1;
            this._maxPayload = -1;
            /**
             * The expiration timestamp of the {@link _pingTimeoutTimer} object is tracked, in case the timer is throttled and the
             * callback is not fired on time. This can happen for example when a laptop is suspended or when a phone is locked.
             */
            this._pingTimeoutTime = Infinity;
            if (uri && "object" === typeof uri) {
                opts = uri;
                uri = null;
            }
            if (uri) {
                const parsedUri = parse(uri);
                opts.hostname = parsedUri.host;
                opts.secure =
                    parsedUri.protocol === "https" || parsedUri.protocol === "wss";
                opts.port = parsedUri.port;
                if (parsedUri.query)
                    opts.query = parsedUri.query;
            }
            else if (opts.host) {
                opts.hostname = parse(opts.host).host;
            }
            installTimerFunctions(this, opts);
            this.secure =
                null != opts.secure
                    ? opts.secure
                    : typeof location !== "undefined" && "https:" === location.protocol;
            if (opts.hostname && !opts.port) {
                // if no port is specified manually, use the protocol default
                opts.port = this.secure ? "443" : "80";
            }
            this.hostname =
                opts.hostname ||
                    (typeof location !== "undefined" ? location.hostname : "localhost");
            this.port =
                opts.port ||
                    (typeof location !== "undefined" && location.port
                        ? location.port
                        : this.secure
                            ? "443"
                            : "80");
            this.transports = [];
            this._transportsByName = {};
            opts.transports.forEach((t) => {
                const transportName = t.prototype.name;
                this.transports.push(transportName);
                this._transportsByName[transportName] = t;
            });
            this.opts = Object.assign({
                path: "/engine.io",
                agent: false,
                withCredentials: false,
                upgrade: true,
                timestampParam: "t",
                rememberUpgrade: false,
                addTrailingSlash: true,
                rejectUnauthorized: true,
                perMessageDeflate: {
                    threshold: 1024,
                },
                transportOptions: {},
                closeOnBeforeunload: false,
            }, opts);
            this.opts.path =
                this.opts.path.replace(/\/$/, "") +
                    (this.opts.addTrailingSlash ? "/" : "");
            if (typeof this.opts.query === "string") {
                this.opts.query = decode(this.opts.query);
            }
            if (withEventListeners) {
                if (this.opts.closeOnBeforeunload) {
                    // Firefox closes the connection when the "beforeunload" event is emitted but not Chrome. This event listener
                    // ensures every browser behaves the same (no "disconnect" event at the Socket.IO level when the page is
                    // closed/reloaded)
                    this._beforeunloadEventListener = () => {
                        if (this.transport) {
                            // silently close the transport
                            this.transport.removeAllListeners();
                            this.transport.close();
                        }
                    };
                    addEventListener("beforeunload", this._beforeunloadEventListener, false);
                }
                if (this.hostname !== "localhost") {
                    this._offlineEventListener = () => {
                        this._onClose("transport close", {
                            description: "network connection lost",
                        });
                    };
                    OFFLINE_EVENT_LISTENERS.push(this._offlineEventListener);
                }
            }
            if (this.opts.withCredentials) {
                this._cookieJar = createCookieJar();
            }
            this._open();
        }
        /**
         * Creates transport of the given type.
         *
         * @param {String} name - transport name
         * @return {Transport}
         * @private
         */
        createTransport(name) {
            const query = Object.assign({}, this.opts.query);
            // append engine.io protocol identifier
            query.EIO = protocol;
            // transport name
            query.transport = name;
            // session id if we already have one
            if (this.id)
                query.sid = this.id;
            const opts = Object.assign({}, this.opts, {
                query,
                socket: this,
                hostname: this.hostname,
                secure: this.secure,
                port: this.port,
            }, this.opts.transportOptions[name]);
            return new this._transportsByName[name](opts);
        }
        /**
         * Initializes transport to use and starts probe.
         *
         * @private
         */
        _open() {
            if (this.transports.length === 0) {
                // Emit error on next tick so it can be listened to
                this.setTimeoutFn(() => {
                    this.emitReserved("error", "No transports available");
                }, 0);
                return;
            }
            const transportName = this.opts.rememberUpgrade &&
                SocketWithoutUpgrade.priorWebsocketSuccess &&
                this.transports.indexOf("websocket") !== -1
                ? "websocket"
                : this.transports[0];
            this.readyState = "opening";
            const transport = this.createTransport(transportName);
            transport.open();
            this.setTransport(transport);
        }
        /**
         * Sets the current transport. Disables the existing one (if any).
         *
         * @private
         */
        setTransport(transport) {
            if (this.transport) {
                this.transport.removeAllListeners();
            }
            // set up transport
            this.transport = transport;
            // set up transport listeners
            transport
                .on("drain", this._onDrain.bind(this))
                .on("packet", this._onPacket.bind(this))
                .on("error", this._onError.bind(this))
                .on("close", (reason) => this._onClose("transport close", reason));
        }
        /**
         * Called when connection is deemed open.
         *
         * @private
         */
        onOpen() {
            this.readyState = "open";
            SocketWithoutUpgrade.priorWebsocketSuccess =
                "websocket" === this.transport.name;
            this.emitReserved("open");
            this.flush();
        }
        /**
         * Handles a packet.
         *
         * @private
         */
        _onPacket(packet) {
            if ("opening" === this.readyState ||
                "open" === this.readyState ||
                "closing" === this.readyState) {
                this.emitReserved("packet", packet);
                // Socket is live - any packet counts
                this.emitReserved("heartbeat");
                switch (packet.type) {
                    case "open":
                        this.onHandshake(JSON.parse(packet.data));
                        break;
                    case "ping":
                        this._sendPacket("pong");
                        this.emitReserved("ping");
                        this.emitReserved("pong");
                        this._resetPingTimeout();
                        break;
                    case "error":
                        const err = new Error("server error");
                        // @ts-ignore
                        err.code = packet.data;
                        this._onError(err);
                        break;
                    case "message":
                        this.emitReserved("data", packet.data);
                        this.emitReserved("message", packet.data);
                        break;
                }
            }
        }
        /**
         * Called upon handshake completion.
         *
         * @param {Object} data - handshake obj
         * @private
         */
        onHandshake(data) {
            this.emitReserved("handshake", data);
            this.id = data.sid;
            this.transport.query.sid = data.sid;
            this._pingInterval = data.pingInterval;
            this._pingTimeout = data.pingTimeout;
            this._maxPayload = data.maxPayload;
            this.onOpen();
            // In case open handler closes socket
            if ("closed" === this.readyState)
                return;
            this._resetPingTimeout();
        }
        /**
         * Sets and resets ping timeout timer based on server pings.
         *
         * @private
         */
        _resetPingTimeout() {
            this.clearTimeoutFn(this._pingTimeoutTimer);
            const delay = this._pingInterval + this._pingTimeout;
            this._pingTimeoutTime = Date.now() + delay;
            this._pingTimeoutTimer = this.setTimeoutFn(() => {
                this._onClose("ping timeout");
            }, delay);
            if (this.opts.autoUnref) {
                this._pingTimeoutTimer.unref();
            }
        }
        /**
         * Called on `drain` event
         *
         * @private
         */
        _onDrain() {
            this.writeBuffer.splice(0, this._prevBufferLen);
            // setting prevBufferLen = 0 is very important
            // for example, when upgrading, upgrade packet is sent over,
            // and a nonzero prevBufferLen could cause problems on `drain`
            this._prevBufferLen = 0;
            if (0 === this.writeBuffer.length) {
                this.emitReserved("drain");
            }
            else {
                this.flush();
            }
        }
        /**
         * Flush write buffers.
         *
         * @private
         */
        flush() {
            if ("closed" !== this.readyState &&
                this.transport.writable &&
                !this.upgrading &&
                this.writeBuffer.length) {
                const packets = this._getWritablePackets();
                this.transport.send(packets);
                // keep track of current length of writeBuffer
                // splice writeBuffer and callbackBuffer on `drain`
                this._prevBufferLen = packets.length;
                this.emitReserved("flush");
            }
        }
        /**
         * Ensure the encoded size of the writeBuffer is below the maxPayload value sent by the server (only for HTTP
         * long-polling)
         *
         * @private
         */
        _getWritablePackets() {
            const shouldCheckPayloadSize = this._maxPayload &&
                this.transport.name === "polling" &&
                this.writeBuffer.length > 1;
            if (!shouldCheckPayloadSize) {
                return this.writeBuffer;
            }
            let payloadSize = 1; // first packet type
            for (let i = 0; i < this.writeBuffer.length; i++) {
                const data = this.writeBuffer[i].data;
                if (data) {
                    payloadSize += byteLength(data);
                }
                if (i > 0 && payloadSize > this._maxPayload) {
                    return this.writeBuffer.slice(0, i);
                }
                payloadSize += 2; // separator + packet type
            }
            return this.writeBuffer;
        }
        /**
         * Checks whether the heartbeat timer has expired but the socket has not yet been notified.
         *
         * Note: this method is private for now because it does not really fit the WebSocket API, but if we put it in the
         * `write()` method then the message would not be buffered by the Socket.IO client.
         *
         * @return {boolean}
         * @private
         */
        /* private */ _hasPingExpired() {
            if (!this._pingTimeoutTime)
                return true;
            const hasExpired = Date.now() > this._pingTimeoutTime;
            if (hasExpired) {
                this._pingTimeoutTime = 0;
                nextTick(() => {
                    this._onClose("ping timeout");
                }, this.setTimeoutFn);
            }
            return hasExpired;
        }
        /**
         * Sends a message.
         *
         * @param {String} msg - message.
         * @param {Object} options.
         * @param {Function} fn - callback function.
         * @return {Socket} for chaining.
         */
        write(msg, options, fn) {
            this._sendPacket("message", msg, options, fn);
            return this;
        }
        /**
         * Sends a message. Alias of {@link Socket#write}.
         *
         * @param {String} msg - message.
         * @param {Object} options.
         * @param {Function} fn - callback function.
         * @return {Socket} for chaining.
         */
        send(msg, options, fn) {
            this._sendPacket("message", msg, options, fn);
            return this;
        }
        /**
         * Sends a packet.
         *
         * @param {String} type - packet type.
         * @param {String} data.
         * @param {Object} options.
         * @param {Function} fn - callback function.
         * @private
         */
        _sendPacket(type, data, options, fn) {
            if ("function" === typeof data) {
                fn = data;
                data = undefined;
            }
            if ("function" === typeof options) {
                fn = options;
                options = null;
            }
            if ("closing" === this.readyState || "closed" === this.readyState) {
                return;
            }
            options = options || {};
            options.compress = false !== options.compress;
            const packet = {
                type: type,
                data: data,
                options: options,
            };
            this.emitReserved("packetCreate", packet);
            this.writeBuffer.push(packet);
            if (fn)
                this.once("flush", fn);
            this.flush();
        }
        /**
         * Closes the connection.
         */
        close() {
            const close = () => {
                this._onClose("forced close");
                this.transport.close();
            };
            const cleanupAndClose = () => {
                this.off("upgrade", cleanupAndClose);
                this.off("upgradeError", cleanupAndClose);
                close();
            };
            const waitForUpgrade = () => {
                // wait for upgrade to finish since we can't send packets while pausing a transport
                this.once("upgrade", cleanupAndClose);
                this.once("upgradeError", cleanupAndClose);
            };
            if ("opening" === this.readyState || "open" === this.readyState) {
                this.readyState = "closing";
                if (this.writeBuffer.length) {
                    this.once("drain", () => {
                        if (this.upgrading) {
                            waitForUpgrade();
                        }
                        else {
                            close();
                        }
                    });
                }
                else if (this.upgrading) {
                    waitForUpgrade();
                }
                else {
                    close();
                }
            }
            return this;
        }
        /**
         * Called upon transport error
         *
         * @private
         */
        _onError(err) {
            SocketWithoutUpgrade.priorWebsocketSuccess = false;
            if (this.opts.tryAllTransports &&
                this.transports.length > 1 &&
                this.readyState === "opening") {
                this.transports.shift();
                return this._open();
            }
            this.emitReserved("error", err);
            this._onClose("transport error", err);
        }
        /**
         * Called upon transport close.
         *
         * @private
         */
        _onClose(reason, description) {
            if ("opening" === this.readyState ||
                "open" === this.readyState ||
                "closing" === this.readyState) {
                // clear timers
                this.clearTimeoutFn(this._pingTimeoutTimer);
                // stop event from firing again for transport
                this.transport.removeAllListeners("close");
                // ensure transport won't stay open
                this.transport.close();
                // ignore further transport communication
                this.transport.removeAllListeners();
                if (withEventListeners) {
                    if (this._beforeunloadEventListener) {
                        removeEventListener("beforeunload", this._beforeunloadEventListener, false);
                    }
                    if (this._offlineEventListener) {
                        const i = OFFLINE_EVENT_LISTENERS.indexOf(this._offlineEventListener);
                        if (i !== -1) {
                            OFFLINE_EVENT_LISTENERS.splice(i, 1);
                        }
                    }
                }
                // set ready state
                this.readyState = "closed";
                // clear session id
                this.id = null;
                // emit close event
                this.emitReserved("close", reason, description);
                // clean buffers after, so users can still
                // grab the buffers on `close` event
                this.writeBuffer = [];
                this._prevBufferLen = 0;
            }
        }
    }
    SocketWithoutUpgrade.protocol = protocol;
    /**
     * This class provides a WebSocket-like interface to connect to an Engine.IO server. The connection will be established
     * with one of the available low-level transports, like HTTP long-polling, WebSocket or WebTransport.
     *
     * This class comes with an upgrade mechanism, which means that once the connection is established with the first
     * low-level transport, it will try to upgrade to a better transport.
     *
     * In order to allow tree-shaking, there are no transports included, that's why the `transports` option is mandatory.
     *
     * @example
     * import { SocketWithUpgrade, WebSocket } from "engine.io-client";
     *
     * const socket = new SocketWithUpgrade({
     *   transports: [WebSocket]
     * });
     *
     * socket.on("open", () => {
     *   socket.send("hello");
     * });
     *
     * @see SocketWithoutUpgrade
     * @see Socket
     */
    class SocketWithUpgrade extends SocketWithoutUpgrade {
        constructor() {
            super(...arguments);
            this._upgrades = [];
        }
        onOpen() {
            super.onOpen();
            if ("open" === this.readyState && this.opts.upgrade) {
                for (let i = 0; i < this._upgrades.length; i++) {
                    this._probe(this._upgrades[i]);
                }
            }
        }
        /**
         * Probes a transport.
         *
         * @param {String} name - transport name
         * @private
         */
        _probe(name) {
            let transport = this.createTransport(name);
            let failed = false;
            SocketWithoutUpgrade.priorWebsocketSuccess = false;
            const onTransportOpen = () => {
                if (failed)
                    return;
                transport.send([{ type: "ping", data: "probe" }]);
                transport.once("packet", (msg) => {
                    if (failed)
                        return;
                    if ("pong" === msg.type && "probe" === msg.data) {
                        this.upgrading = true;
                        this.emitReserved("upgrading", transport);
                        if (!transport)
                            return;
                        SocketWithoutUpgrade.priorWebsocketSuccess =
                            "websocket" === transport.name;
                        this.transport.pause(() => {
                            if (failed)
                                return;
                            if ("closed" === this.readyState)
                                return;
                            cleanup();
                            this.setTransport(transport);
                            transport.send([{ type: "upgrade" }]);
                            this.emitReserved("upgrade", transport);
                            transport = null;
                            this.upgrading = false;
                            this.flush();
                        });
                    }
                    else {
                        const err = new Error("probe error");
                        // @ts-ignore
                        err.transport = transport.name;
                        this.emitReserved("upgradeError", err);
                    }
                });
            };
            function freezeTransport() {
                if (failed)
                    return;
                // Any callback called by transport should be ignored since now
                failed = true;
                cleanup();
                transport.close();
                transport = null;
            }
            // Handle any error that happens while probing
            const onerror = (err) => {
                const error = new Error("probe error: " + err);
                // @ts-ignore
                error.transport = transport.name;
                freezeTransport();
                this.emitReserved("upgradeError", error);
            };
            function onTransportClose() {
                onerror("transport closed");
            }
            // When the socket is closed while we're probing
            function onclose() {
                onerror("socket closed");
            }
            // When the socket is upgraded while we're probing
            function onupgrade(to) {
                if (transport && to.name !== transport.name) {
                    freezeTransport();
                }
            }
            // Remove all listeners on the transport and on self
            const cleanup = () => {
                transport.removeListener("open", onTransportOpen);
                transport.removeListener("error", onerror);
                transport.removeListener("close", onTransportClose);
                this.off("close", onclose);
                this.off("upgrading", onupgrade);
            };
            transport.once("open", onTransportOpen);
            transport.once("error", onerror);
            transport.once("close", onTransportClose);
            this.once("close", onclose);
            this.once("upgrading", onupgrade);
            if (this._upgrades.indexOf("webtransport") !== -1 &&
                name !== "webtransport") {
                // favor WebTransport
                this.setTimeoutFn(() => {
                    if (!failed) {
                        transport.open();
                    }
                }, 200);
            }
            else {
                transport.open();
            }
        }
        onHandshake(data) {
            this._upgrades = this._filterUpgrades(data.upgrades);
            super.onHandshake(data);
        }
        /**
         * Filters upgrades, returning only those matching client transports.
         *
         * @param {Array} upgrades - server upgrades
         * @private
         */
        _filterUpgrades(upgrades) {
            const filteredUpgrades = [];
            for (let i = 0; i < upgrades.length; i++) {
                if (~this.transports.indexOf(upgrades[i]))
                    filteredUpgrades.push(upgrades[i]);
            }
            return filteredUpgrades;
        }
    }
    /**
     * This class provides a WebSocket-like interface to connect to an Engine.IO server. The connection will be established
     * with one of the available low-level transports, like HTTP long-polling, WebSocket or WebTransport.
     *
     * This class comes with an upgrade mechanism, which means that once the connection is established with the first
     * low-level transport, it will try to upgrade to a better transport.
     *
     * @example
     * import { Socket } from "engine.io-client";
     *
     * const socket = new Socket();
     *
     * socket.on("open", () => {
     *   socket.send("hello");
     * });
     *
     * @see SocketWithoutUpgrade
     * @see SocketWithUpgrade
     */
    let Socket$1 = class Socket extends SocketWithUpgrade {
        constructor(uri, opts = {}) {
            const isOptionsOnly = typeof uri === "object";
            const o = isOptionsOnly ? { ...uri } : { ...opts };
            if (!o.transports ||
                (o.transports && typeof o.transports[0] === "string")) {
                o.transports = (o.transports || ["polling", "websocket", "webtransport"])
                    .map((transportName) => transports[transportName])
                    .filter((t) => !!t);
            }
            super(isOptionsOnly ? o : uri, o);
        }
    };

    /**
     * URL parser.
     *
     * @param uri - url
     * @param path - the request path of the connection
     * @param loc - An object meant to mimic window.location.
     *        Defaults to window.location.
     * @public
     */
    function url(uri, path = "", loc) {
        let obj = uri;
        // default to window.location
        loc = loc || (typeof location !== "undefined" && location);
        if (null == uri)
            uri = loc.protocol + "//" + loc.host;
        // relative path support
        if (typeof uri === "string") {
            if ("/" === uri.charAt(0)) {
                if ("/" === uri.charAt(1)) {
                    uri = loc.protocol + uri;
                }
                else {
                    uri = loc.host + uri;
                }
            }
            if (!/^(https?|wss?):\/\//.test(uri)) {
                if ("undefined" !== typeof loc) {
                    uri = loc.protocol + "//" + uri;
                }
                else {
                    uri = "https://" + uri;
                }
            }
            // parse
            obj = parse(uri);
        }
        // make sure we treat `localhost:80` and `localhost` equally
        if (!obj.port) {
            if (/^(http|ws)$/.test(obj.protocol)) {
                obj.port = "80";
            }
            else if (/^(http|ws)s$/.test(obj.protocol)) {
                obj.port = "443";
            }
        }
        obj.path = obj.path || "/";
        const ipv6 = obj.host.indexOf(":") !== -1;
        const host = ipv6 ? "[" + obj.host + "]" : obj.host;
        // define unique id
        obj.id = obj.protocol + "://" + host + ":" + obj.port + path;
        // define href
        obj.href =
            obj.protocol +
                "://" +
                host +
                (loc && loc.port === obj.port ? "" : ":" + obj.port);
        return obj;
    }

    const withNativeArrayBuffer = typeof ArrayBuffer === "function";
    const isView = (obj) => {
        return typeof ArrayBuffer.isView === "function"
            ? ArrayBuffer.isView(obj)
            : obj.buffer instanceof ArrayBuffer;
    };
    const toString = Object.prototype.toString;
    const withNativeBlob = typeof Blob === "function" ||
        (typeof Blob !== "undefined" &&
            toString.call(Blob) === "[object BlobConstructor]");
    const withNativeFile = typeof File === "function" ||
        (typeof File !== "undefined" &&
            toString.call(File) === "[object FileConstructor]");
    /**
     * Returns true if obj is a Buffer, an ArrayBuffer, a Blob or a File.
     *
     * @private
     */
    function isBinary(obj) {
        return ((withNativeArrayBuffer && (obj instanceof ArrayBuffer || isView(obj))) ||
            (withNativeBlob && obj instanceof Blob) ||
            (withNativeFile && obj instanceof File));
    }
    function hasBinary(obj, toJSON) {
        if (!obj || typeof obj !== "object") {
            return false;
        }
        if (Array.isArray(obj)) {
            for (let i = 0, l = obj.length; i < l; i++) {
                if (hasBinary(obj[i])) {
                    return true;
                }
            }
            return false;
        }
        if (isBinary(obj)) {
            return true;
        }
        if (obj.toJSON &&
            typeof obj.toJSON === "function" &&
            arguments.length === 1) {
            return hasBinary(obj.toJSON(), true);
        }
        for (const key in obj) {
            if (Object.prototype.hasOwnProperty.call(obj, key) && hasBinary(obj[key])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Replaces every Buffer | ArrayBuffer | Blob | File in packet with a numbered placeholder.
     *
     * @param {Object} packet - socket.io event packet
     * @return {Object} with deconstructed packet and list of buffers
     * @public
     */
    function deconstructPacket(packet) {
        const buffers = [];
        const packetData = packet.data;
        const pack = packet;
        pack.data = _deconstructPacket(packetData, buffers);
        pack.attachments = buffers.length; // number of binary 'attachments'
        return { packet: pack, buffers: buffers };
    }
    function _deconstructPacket(data, buffers, toJSON) {
        if (!data)
            return data;
        if (isBinary(data)) {
            const placeholder = { _placeholder: true, num: buffers.length };
            buffers.push(data);
            return placeholder;
        }
        else if (Array.isArray(data)) {
            const newData = new Array(data.length);
            for (let i = 0; i < data.length; i++) {
                newData[i] = _deconstructPacket(data[i], buffers);
            }
            return newData;
        }
        else if (typeof data === "object" && !(data instanceof Date)) {
            if (data.toJSON && typeof data.toJSON === "function" && !toJSON) {
                return _deconstructPacket(data.toJSON(), buffers, true);
            }
            const newData = {};
            for (const key in data) {
                if (Object.prototype.hasOwnProperty.call(data, key)) {
                    newData[key] = _deconstructPacket(data[key], buffers);
                }
            }
            return newData;
        }
        return data;
    }
    /**
     * Reconstructs a binary packet from its placeholder packet and buffers
     *
     * @param {Object} packet - event packet with placeholders
     * @param {Array} buffers - binary buffers to put in placeholder positions
     * @return {Object} reconstructed packet
     * @public
     */
    function reconstructPacket(packet, buffers) {
        packet.data = _reconstructPacket(packet.data, buffers);
        delete packet.attachments; // no longer useful
        return packet;
    }
    function _reconstructPacket(data, buffers) {
        if (!data)
            return data;
        if (data && data._placeholder === true) {
            const isIndexValid = typeof data.num === "number" &&
                data.num >= 0 &&
                data.num < buffers.length;
            if (isIndexValid) {
                return buffers[data.num]; // appropriate buffer (should be natural order anyway)
            }
            else {
                throw new Error("illegal attachments");
            }
        }
        else if (Array.isArray(data)) {
            for (let i = 0; i < data.length; i++) {
                data[i] = _reconstructPacket(data[i], buffers);
            }
        }
        else if (typeof data === "object") {
            for (const key in data) {
                if (Object.prototype.hasOwnProperty.call(data, key)) {
                    data[key] = _reconstructPacket(data[key], buffers);
                }
            }
        }
        return data;
    }

    /**
     * These strings must not be used as event names, as they have a special meaning.
     */
    const RESERVED_EVENTS$1 = [
        "connect", // used on the client side
        "connect_error", // used on the client side
        "disconnect", // used on both sides
        "disconnecting", // used on the server side
        "newListener", // used by the Node.js EventEmitter
        "removeListener", // used by the Node.js EventEmitter
    ];
    var PacketType;
    (function (PacketType) {
        PacketType[PacketType["CONNECT"] = 0] = "CONNECT";
        PacketType[PacketType["DISCONNECT"] = 1] = "DISCONNECT";
        PacketType[PacketType["EVENT"] = 2] = "EVENT";
        PacketType[PacketType["ACK"] = 3] = "ACK";
        PacketType[PacketType["CONNECT_ERROR"] = 4] = "CONNECT_ERROR";
        PacketType[PacketType["BINARY_EVENT"] = 5] = "BINARY_EVENT";
        PacketType[PacketType["BINARY_ACK"] = 6] = "BINARY_ACK";
    })(PacketType || (PacketType = {}));
    /**
     * A socket.io Encoder instance
     */
    class Encoder {
        /**
         * Encoder constructor
         *
         * @param {function} replacer - custom replacer to pass down to JSON.parse
         */
        constructor(replacer) {
            this.replacer = replacer;
        }
        /**
         * Encode a packet as a single string if non-binary, or as a
         * buffer sequence, depending on packet type.
         *
         * @param {Object} obj - packet object
         */
        encode(obj) {
            if (obj.type === PacketType.EVENT || obj.type === PacketType.ACK) {
                if (hasBinary(obj)) {
                    return this.encodeAsBinary({
                        type: obj.type === PacketType.EVENT
                            ? PacketType.BINARY_EVENT
                            : PacketType.BINARY_ACK,
                        nsp: obj.nsp,
                        data: obj.data,
                        id: obj.id,
                    });
                }
            }
            return [this.encodeAsString(obj)];
        }
        /**
         * Encode packet as string.
         */
        encodeAsString(obj) {
            // first is type
            let str = "" + obj.type;
            // attachments if we have them
            if (obj.type === PacketType.BINARY_EVENT ||
                obj.type === PacketType.BINARY_ACK) {
                str += obj.attachments + "-";
            }
            // if we have a namespace other than `/`
            // we append it followed by a comma `,`
            if (obj.nsp && "/" !== obj.nsp) {
                str += obj.nsp + ",";
            }
            // immediately followed by the id
            if (null != obj.id) {
                str += obj.id;
            }
            // json data
            if (null != obj.data) {
                str += JSON.stringify(obj.data, this.replacer);
            }
            return str;
        }
        /**
         * Encode packet as 'buffer sequence' by removing blobs, and
         * deconstructing packet into object with placeholders and
         * a list of buffers.
         */
        encodeAsBinary(obj) {
            const deconstruction = deconstructPacket(obj);
            const pack = this.encodeAsString(deconstruction.packet);
            const buffers = deconstruction.buffers;
            buffers.unshift(pack); // add packet info to beginning of data list
            return buffers; // write all the buffers
        }
    }
    /**
     * A socket.io Decoder instance
     *
     * @return {Object} decoder
     */
    class Decoder extends Emitter {
        /**
         * Decoder constructor
         */
        constructor(opts) {
            super();
            this.opts = Object.assign({
                reviver: undefined,
                maxAttachments: 10,
            }, typeof opts === "function" ? { reviver: opts } : opts);
        }
        /**
         * Decodes an encoded packet string into packet JSON.
         *
         * @param {String} obj - encoded packet
         */
        add(obj) {
            let packet;
            if (typeof obj === "string") {
                if (this.reconstructor) {
                    throw new Error("got plaintext data when reconstructing a packet");
                }
                packet = this.decodeString(obj);
                const isBinaryEvent = packet.type === PacketType.BINARY_EVENT;
                if (isBinaryEvent || packet.type === PacketType.BINARY_ACK) {
                    packet.type = isBinaryEvent ? PacketType.EVENT : PacketType.ACK;
                    // binary packet's json
                    this.reconstructor = new BinaryReconstructor(packet);
                }
                else {
                    // non-binary full packet
                    super.emitReserved("decoded", packet);
                }
            }
            else if (isBinary(obj) || obj.base64) {
                // raw binary data
                if (!this.reconstructor) {
                    throw new Error("got binary data when not reconstructing a packet");
                }
                else {
                    packet = this.reconstructor.takeBinaryData(obj);
                    if (packet) {
                        // received final buffer
                        this.reconstructor = null;
                        super.emitReserved("decoded", packet);
                    }
                }
            }
            else {
                throw new Error("Unknown type: " + obj);
            }
        }
        /**
         * Decode a packet String (JSON data)
         *
         * @param {String} str
         * @return {Object} packet
         */
        decodeString(str) {
            let i = 0;
            // look up type
            const p = {
                type: Number(str.charAt(0)),
            };
            if (PacketType[p.type] === undefined) {
                throw new Error("unknown packet type " + p.type);
            }
            // look up attachments if type binary
            if (p.type === PacketType.BINARY_EVENT ||
                p.type === PacketType.BINARY_ACK) {
                const start = i + 1;
                while (str.charAt(++i) !== "-" && i != str.length) { }
                const buf = str.substring(start, i);
                if (buf != Number(buf) || str.charAt(i) !== "-") {
                    throw new Error("Illegal attachments");
                }
                const n = Number(buf);
                if (!isInteger(n) || n < 1) {
                    throw new Error("Illegal attachments");
                }
                else if (n > this.opts.maxAttachments) {
                    throw new Error("too many attachments");
                }
                p.attachments = n;
            }
            // look up namespace (if any)
            if ("/" === str.charAt(i + 1)) {
                const start = i + 1;
                while (++i) {
                    const c = str.charAt(i);
                    if ("," === c)
                        break;
                    if (i === str.length)
                        break;
                }
                p.nsp = str.substring(start, i);
            }
            else {
                p.nsp = "/";
            }
            // look up id
            const next = str.charAt(i + 1);
            if ("" !== next && Number(next) == next) {
                const start = i + 1;
                while (++i) {
                    const c = str.charAt(i);
                    if (null == c || Number(c) != c) {
                        --i;
                        break;
                    }
                    if (i === str.length)
                        break;
                }
                p.id = Number(str.substring(start, i + 1));
            }
            // look up json data
            if (str.charAt(++i)) {
                const payload = this.tryParse(str.substr(i));
                if (Decoder.isPayloadValid(p.type, payload)) {
                    p.data = payload;
                }
                else {
                    throw new Error("invalid payload");
                }
            }
            return p;
        }
        tryParse(str) {
            try {
                return JSON.parse(str, this.opts.reviver);
            }
            catch (e) {
                return false;
            }
        }
        static isPayloadValid(type, payload) {
            switch (type) {
                case PacketType.CONNECT:
                    return isObject(payload);
                case PacketType.DISCONNECT:
                    return payload === undefined;
                case PacketType.CONNECT_ERROR:
                    return typeof payload === "string" || isObject(payload);
                case PacketType.EVENT:
                case PacketType.BINARY_EVENT:
                    return (Array.isArray(payload) &&
                        (typeof payload[0] === "number" ||
                            (typeof payload[0] === "string" &&
                                RESERVED_EVENTS$1.indexOf(payload[0]) === -1)));
                case PacketType.ACK:
                case PacketType.BINARY_ACK:
                    return Array.isArray(payload);
            }
        }
        /**
         * Deallocates a parser's resources
         */
        destroy() {
            if (this.reconstructor) {
                this.reconstructor.finishedReconstruction();
                this.reconstructor = null;
            }
        }
    }
    /**
     * A manager of a binary event's 'buffer sequence'. Should
     * be constructed whenever a packet of type BINARY_EVENT is
     * decoded.
     *
     * @param {Object} packet
     * @return {BinaryReconstructor} initialized reconstructor
     */
    class BinaryReconstructor {
        constructor(packet) {
            this.packet = packet;
            this.buffers = [];
            this.reconPack = packet;
        }
        /**
         * Method to be called when binary data received from connection
         * after a BINARY_EVENT packet.
         *
         * @param {Buffer | ArrayBuffer} binData - the raw binary data received
         * @return {null | Object} returns null if more binary data is expected or
         *   a reconstructed packet object if all buffers have been received.
         */
        takeBinaryData(binData) {
            this.buffers.push(binData);
            if (this.buffers.length === this.reconPack.attachments) {
                // done with buffer list
                const packet = reconstructPacket(this.reconPack, this.buffers);
                this.finishedReconstruction();
                return packet;
            }
            return null;
        }
        /**
         * Cleans up binary packet reconstruction variables.
         */
        finishedReconstruction() {
            this.reconPack = null;
            this.buffers = [];
        }
    }
    // see https://caniuse.com/mdn-javascript_builtins_number_isinteger
    const isInteger = Number.isInteger ||
        function (value) {
            return (typeof value === "number" &&
                isFinite(value) &&
                Math.floor(value) === value);
        };
    // see https://stackoverflow.com/questions/8511281/check-if-a-value-is-an-object-in-javascript
    function isObject(value) {
        return Object.prototype.toString.call(value) === "[object Object]";
    }

    var parser = /*#__PURE__*/Object.freeze({
        __proto__: null,
        Decoder: Decoder,
        Encoder: Encoder,
        get PacketType () { return PacketType; }
    });

    function on(obj, ev, fn) {
        obj.on(ev, fn);
        return function subDestroy() {
            obj.off(ev, fn);
        };
    }

    /**
     * Internal events.
     * These events can't be emitted by the user.
     */
    const RESERVED_EVENTS = Object.freeze({
        connect: 1,
        connect_error: 1,
        disconnect: 1,
        disconnecting: 1,
        // EventEmitter reserved events: https://nodejs.org/api/events.html#events_event_newlistener
        newListener: 1,
        removeListener: 1,
    });
    /**
     * A Socket is the fundamental class for interacting with the server.
     *
     * A Socket belongs to a certain Namespace (by default /) and uses an underlying {@link Manager} to communicate.
     *
     * @example
     * const socket = io();
     *
     * socket.on("connect", () => {
     *   console.log("connected");
     * });
     *
     * // send an event to the server
     * socket.emit("foo", "bar");
     *
     * socket.on("foobar", () => {
     *   // an event was received from the server
     * });
     *
     * // upon disconnection
     * socket.on("disconnect", (reason) => {
     *   console.log(`disconnected due to ${reason}`);
     * });
     */
    class Socket extends Emitter {
        /**
         * `Socket` constructor.
         */
        constructor(io, nsp, opts) {
            super();
            /**
             * Whether the socket is currently connected to the server.
             *
             * @example
             * const socket = io();
             *
             * socket.on("connect", () => {
             *   console.log(socket.connected); // true
             * });
             *
             * socket.on("disconnect", () => {
             *   console.log(socket.connected); // false
             * });
             */
            this.connected = false;
            /**
             * Whether the connection state was recovered after a temporary disconnection. In that case, any missed packets will
             * be transmitted by the server.
             */
            this.recovered = false;
            /**
             * Buffer for packets received before the CONNECT packet
             */
            this.receiveBuffer = [];
            /**
             * Buffer for packets that will be sent once the socket is connected
             */
            this.sendBuffer = [];
            /**
             * The queue of packets to be sent with retry in case of failure.
             *
             * Packets are sent one by one, each waiting for the server acknowledgement, in order to guarantee the delivery order.
             * @private
             */
            this._queue = [];
            /**
             * A sequence to generate the ID of the {@link QueuedPacket}.
             * @private
             */
            this._queueSeq = 0;
            this.ids = 0;
            /**
             * A map containing acknowledgement handlers.
             *
             * The `withError` attribute is used to differentiate handlers that accept an error as first argument:
             *
             * - `socket.emit("test", (err, value) => { ... })` with `ackTimeout` option
             * - `socket.timeout(5000).emit("test", (err, value) => { ... })`
             * - `const value = await socket.emitWithAck("test")`
             *
             * From those that don't:
             *
             * - `socket.emit("test", (value) => { ... });`
             *
             * In the first case, the handlers will be called with an error when:
             *
             * - the timeout is reached
             * - the socket gets disconnected
             *
             * In the second case, the handlers will be simply discarded upon disconnection, since the client will never receive
             * an acknowledgement from the server.
             *
             * @private
             */
            this.acks = {};
            this.flags = {};
            this.io = io;
            this.nsp = nsp;
            if (opts && opts.auth) {
                this.auth = opts.auth;
            }
            this._opts = Object.assign({}, opts);
            if (this.io._autoConnect)
                this.open();
        }
        /**
         * Whether the socket is currently disconnected
         *
         * @example
         * const socket = io();
         *
         * socket.on("connect", () => {
         *   console.log(socket.disconnected); // false
         * });
         *
         * socket.on("disconnect", () => {
         *   console.log(socket.disconnected); // true
         * });
         */
        get disconnected() {
            return !this.connected;
        }
        /**
         * Subscribe to open, close and packet events
         *
         * @private
         */
        subEvents() {
            if (this.subs)
                return;
            const io = this.io;
            this.subs = [
                on(io, "open", this.onopen.bind(this)),
                on(io, "packet", this.onpacket.bind(this)),
                on(io, "error", this.onerror.bind(this)),
                on(io, "close", this.onclose.bind(this)),
            ];
        }
        /**
         * Whether the Socket will try to reconnect when its Manager connects or reconnects.
         *
         * @example
         * const socket = io();
         *
         * console.log(socket.active); // true
         *
         * socket.on("disconnect", (reason) => {
         *   if (reason === "io server disconnect") {
         *     // the disconnection was initiated by the server, you need to manually reconnect
         *     console.log(socket.active); // false
         *   }
         *   // else the socket will automatically try to reconnect
         *   console.log(socket.active); // true
         * });
         */
        get active() {
            return !!this.subs;
        }
        /**
         * "Opens" the socket.
         *
         * @example
         * const socket = io({
         *   autoConnect: false
         * });
         *
         * socket.connect();
         */
        connect() {
            if (this.connected)
                return this;
            this.subEvents();
            if (!this.io["_reconnecting"])
                this.io.open(); // ensure open
            if ("open" === this.io._readyState)
                this.onopen();
            return this;
        }
        /**
         * Alias for {@link connect()}.
         */
        open() {
            return this.connect();
        }
        /**
         * Sends a `message` event.
         *
         * This method mimics the WebSocket.send() method.
         *
         * @see https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/send
         *
         * @example
         * socket.send("hello");
         *
         * // this is equivalent to
         * socket.emit("message", "hello");
         *
         * @return self
         */
        send(...args) {
            args.unshift("message");
            this.emit.apply(this, args);
            return this;
        }
        /**
         * Override `emit`.
         * If the event is in `events`, it's emitted normally.
         *
         * @example
         * socket.emit("hello", "world");
         *
         * // all serializable datastructures are supported (no need to call JSON.stringify)
         * socket.emit("hello", 1, "2", { 3: ["4"], 5: Uint8Array.from([6]) });
         *
         * // with an acknowledgement from the server
         * socket.emit("hello", "world", (val) => {
         *   // ...
         * });
         *
         * @return self
         */
        emit(ev, ...args) {
            var _a, _b, _c;
            if (RESERVED_EVENTS.hasOwnProperty(ev)) {
                throw new Error('"' + ev.toString() + '" is a reserved event name');
            }
            args.unshift(ev);
            if (this._opts.retries && !this.flags.fromQueue && !this.flags.volatile) {
                this._addToQueue(args);
                return this;
            }
            const packet = {
                type: PacketType.EVENT,
                data: args,
            };
            packet.options = {};
            packet.options.compress = this.flags.compress !== false;
            // event ack callback
            if ("function" === typeof args[args.length - 1]) {
                const id = this.ids++;
                const ack = args.pop();
                this._registerAckCallback(id, ack);
                packet.id = id;
            }
            const isTransportWritable = (_b = (_a = this.io.engine) === null || _a === void 0 ? void 0 : _a.transport) === null || _b === void 0 ? void 0 : _b.writable;
            const isConnected = this.connected && !((_c = this.io.engine) === null || _c === void 0 ? void 0 : _c._hasPingExpired());
            const discardPacket = this.flags.volatile && !isTransportWritable;
            if (discardPacket) ;
            else if (isConnected) {
                this.notifyOutgoingListeners(packet);
                this.packet(packet);
            }
            else {
                this.sendBuffer.push(packet);
            }
            this.flags = {};
            return this;
        }
        /**
         * @private
         */
        _registerAckCallback(id, ack) {
            var _a;
            const timeout = (_a = this.flags.timeout) !== null && _a !== void 0 ? _a : this._opts.ackTimeout;
            if (timeout === undefined) {
                this.acks[id] = ack;
                return;
            }
            // @ts-ignore
            const timer = this.io.setTimeoutFn(() => {
                delete this.acks[id];
                for (let i = 0; i < this.sendBuffer.length; i++) {
                    if (this.sendBuffer[i].id === id) {
                        this.sendBuffer.splice(i, 1);
                    }
                }
                ack.call(this, new Error("operation has timed out"));
            }, timeout);
            const fn = (...args) => {
                // @ts-ignore
                this.io.clearTimeoutFn(timer);
                ack.apply(this, args);
            };
            fn.withError = true;
            this.acks[id] = fn;
        }
        /**
         * Emits an event and waits for an acknowledgement
         *
         * @example
         * // without timeout
         * const response = await socket.emitWithAck("hello", "world");
         *
         * // with a specific timeout
         * try {
         *   const response = await socket.timeout(1000).emitWithAck("hello", "world");
         * } catch (err) {
         *   // the server did not acknowledge the event in the given delay
         * }
         *
         * @return a Promise that will be fulfilled when the server acknowledges the event
         */
        emitWithAck(ev, ...args) {
            return new Promise((resolve, reject) => {
                const fn = (arg1, arg2) => {
                    return arg1 ? reject(arg1) : resolve(arg2);
                };
                fn.withError = true;
                args.push(fn);
                this.emit(ev, ...args);
            });
        }
        /**
         * Add the packet to the queue.
         * @param args
         * @private
         */
        _addToQueue(args) {
            let ack;
            if (typeof args[args.length - 1] === "function") {
                ack = args.pop();
            }
            const packet = {
                id: this._queueSeq++,
                tryCount: 0,
                pending: false,
                args,
                flags: Object.assign({ fromQueue: true }, this.flags),
            };
            args.push((err, ...responseArgs) => {
                if (packet !== this._queue[0]) ;
                const hasError = err !== null;
                if (hasError) {
                    if (packet.tryCount > this._opts.retries) {
                        this._queue.shift();
                        if (ack) {
                            ack(err);
                        }
                    }
                }
                else {
                    this._queue.shift();
                    if (ack) {
                        ack(null, ...responseArgs);
                    }
                }
                packet.pending = false;
                return this._drainQueue();
            });
            this._queue.push(packet);
            this._drainQueue();
        }
        /**
         * Send the first packet of the queue, and wait for an acknowledgement from the server.
         * @param force - whether to resend a packet that has not been acknowledged yet
         *
         * @private
         */
        _drainQueue(force = false) {
            if (!this.connected || this._queue.length === 0) {
                return;
            }
            const packet = this._queue[0];
            if (packet.pending && !force) {
                return;
            }
            packet.pending = true;
            packet.tryCount++;
            this.flags = packet.flags;
            this.emit.apply(this, packet.args);
        }
        /**
         * Sends a packet.
         *
         * @param packet
         * @private
         */
        packet(packet) {
            packet.nsp = this.nsp;
            this.io._packet(packet);
        }
        /**
         * Called upon engine `open`.
         *
         * @private
         */
        onopen() {
            if (typeof this.auth == "function") {
                this.auth((data) => {
                    this._sendConnectPacket(data);
                });
            }
            else {
                this._sendConnectPacket(this.auth);
            }
        }
        /**
         * Sends a CONNECT packet to initiate the Socket.IO session.
         *
         * @param data
         * @private
         */
        _sendConnectPacket(data) {
            this.packet({
                type: PacketType.CONNECT,
                data: this._pid
                    ? Object.assign({ pid: this._pid, offset: this._lastOffset }, data)
                    : data,
            });
        }
        /**
         * Called upon engine or manager `error`.
         *
         * @param err
         * @private
         */
        onerror(err) {
            if (!this.connected) {
                this.emitReserved("connect_error", err);
            }
        }
        /**
         * Called upon engine `close`.
         *
         * @param reason
         * @param description
         * @private
         */
        onclose(reason, description) {
            this.connected = false;
            delete this.id;
            this.emitReserved("disconnect", reason, description);
            this._clearAcks();
        }
        /**
         * Clears the acknowledgement handlers upon disconnection, since the client will never receive an acknowledgement from
         * the server.
         *
         * @private
         */
        _clearAcks() {
            Object.keys(this.acks).forEach((id) => {
                const isBuffered = this.sendBuffer.some((packet) => String(packet.id) === id);
                if (!isBuffered) {
                    // note: handlers that do not accept an error as first argument are ignored here
                    const ack = this.acks[id];
                    delete this.acks[id];
                    if (ack.withError) {
                        ack.call(this, new Error("socket has been disconnected"));
                    }
                }
            });
        }
        /**
         * Called with socket packet.
         *
         * @param packet
         * @private
         */
        onpacket(packet) {
            const sameNamespace = packet.nsp === this.nsp;
            if (!sameNamespace)
                return;
            switch (packet.type) {
                case PacketType.CONNECT:
                    if (packet.data && packet.data.sid) {
                        this.onconnect(packet.data.sid, packet.data.pid);
                    }
                    else {
                        this.emitReserved("connect_error", new Error("It seems you are trying to reach a Socket.IO server in v2.x with a v3.x client, but they are not compatible (more information here: https://socket.io/docs/v3/migrating-from-2-x-to-3-0/)"));
                    }
                    break;
                case PacketType.EVENT:
                case PacketType.BINARY_EVENT:
                    this.onevent(packet);
                    break;
                case PacketType.ACK:
                case PacketType.BINARY_ACK:
                    this.onack(packet);
                    break;
                case PacketType.DISCONNECT:
                    this.ondisconnect();
                    break;
                case PacketType.CONNECT_ERROR:
                    this.destroy();
                    const err = new Error(packet.data.message);
                    // @ts-ignore
                    err.data = packet.data.data;
                    this.emitReserved("connect_error", err);
                    break;
            }
        }
        /**
         * Called upon a server event.
         *
         * @param packet
         * @private
         */
        onevent(packet) {
            const args = packet.data || [];
            if (null != packet.id) {
                args.push(this.ack(packet.id));
            }
            if (this.connected) {
                this.emitEvent(args);
            }
            else {
                this.receiveBuffer.push(Object.freeze(args));
            }
        }
        emitEvent(args) {
            if (this._anyListeners && this._anyListeners.length) {
                const listeners = this._anyListeners.slice();
                for (const listener of listeners) {
                    listener.apply(this, args);
                }
            }
            super.emit.apply(this, args);
            if (this._pid && args.length && typeof args[args.length - 1] === "string") {
                this._lastOffset = args[args.length - 1];
            }
        }
        /**
         * Produces an ack callback to emit with an event.
         *
         * @private
         */
        ack(id) {
            const self = this;
            let sent = false;
            return function (...args) {
                // prevent double callbacks
                if (sent)
                    return;
                sent = true;
                self.packet({
                    type: PacketType.ACK,
                    id: id,
                    data: args,
                });
            };
        }
        /**
         * Called upon a server acknowledgement.
         *
         * @param packet
         * @private
         */
        onack(packet) {
            const ack = this.acks[packet.id];
            if (typeof ack !== "function") {
                return;
            }
            delete this.acks[packet.id];
            // @ts-ignore FIXME ack is incorrectly inferred as 'never'
            if (ack.withError) {
                packet.data.unshift(null);
            }
            // @ts-ignore
            ack.apply(this, packet.data);
        }
        /**
         * Called upon server connect.
         *
         * @private
         */
        onconnect(id, pid) {
            this.id = id;
            this.recovered = pid && this._pid === pid;
            this._pid = pid; // defined only if connection state recovery is enabled
            this.connected = true;
            this.emitBuffered();
            this._drainQueue(true);
            this.emitReserved("connect");
        }
        /**
         * Emit buffered events (received and emitted).
         *
         * @private
         */
        emitBuffered() {
            this.receiveBuffer.forEach((args) => this.emitEvent(args));
            this.receiveBuffer = [];
            this.sendBuffer.forEach((packet) => {
                this.notifyOutgoingListeners(packet);
                this.packet(packet);
            });
            this.sendBuffer = [];
        }
        /**
         * Called upon server disconnect.
         *
         * @private
         */
        ondisconnect() {
            this.destroy();
            this.onclose("io server disconnect");
        }
        /**
         * Called upon forced client/server side disconnections,
         * this method ensures the manager stops tracking us and
         * that reconnections don't get triggered for this.
         *
         * @private
         */
        destroy() {
            if (this.subs) {
                // clean subscriptions to avoid reconnections
                this.subs.forEach((subDestroy) => subDestroy());
                this.subs = undefined;
            }
            this.io["_destroy"](this);
        }
        /**
         * Disconnects the socket manually. In that case, the socket will not try to reconnect.
         *
         * If this is the last active Socket instance of the {@link Manager}, the low-level connection will be closed.
         *
         * @example
         * const socket = io();
         *
         * socket.on("disconnect", (reason) => {
         *   // console.log(reason); prints "io client disconnect"
         * });
         *
         * socket.disconnect();
         *
         * @return self
         */
        disconnect() {
            if (this.connected) {
                this.packet({ type: PacketType.DISCONNECT });
            }
            // remove socket from pool
            this.destroy();
            if (this.connected) {
                // fire events
                this.onclose("io client disconnect");
            }
            return this;
        }
        /**
         * Alias for {@link disconnect()}.
         *
         * @return self
         */
        close() {
            return this.disconnect();
        }
        /**
         * Sets the compress flag.
         *
         * @example
         * socket.compress(false).emit("hello");
         *
         * @param compress - if `true`, compresses the sending data
         * @return self
         */
        compress(compress) {
            this.flags.compress = compress;
            return this;
        }
        /**
         * Sets a modifier for a subsequent event emission that the event message will be dropped when this socket is not
         * ready to send messages.
         *
         * @example
         * socket.volatile.emit("hello"); // the server may or may not receive it
         *
         * @returns self
         */
        get volatile() {
            this.flags.volatile = true;
            return this;
        }
        /**
         * Sets a modifier for a subsequent event emission that the callback will be called with an error when the
         * given number of milliseconds have elapsed without an acknowledgement from the server:
         *
         * @example
         * socket.timeout(5000).emit("my-event", (err) => {
         *   if (err) {
         *     // the server did not acknowledge the event in the given delay
         *   }
         * });
         *
         * @returns self
         */
        timeout(timeout) {
            this.flags.timeout = timeout;
            return this;
        }
        /**
         * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
         * callback.
         *
         * @example
         * socket.onAny((event, ...args) => {
         *   console.log(`got ${event}`);
         * });
         *
         * @param listener
         */
        onAny(listener) {
            this._anyListeners = this._anyListeners || [];
            this._anyListeners.push(listener);
            return this;
        }
        /**
         * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
         * callback. The listener is added to the beginning of the listeners array.
         *
         * @example
         * socket.prependAny((event, ...args) => {
         *   console.log(`got event ${event}`);
         * });
         *
         * @param listener
         */
        prependAny(listener) {
            this._anyListeners = this._anyListeners || [];
            this._anyListeners.unshift(listener);
            return this;
        }
        /**
         * Removes the listener that will be fired when any event is emitted.
         *
         * @example
         * const catchAllListener = (event, ...args) => {
         *   console.log(`got event ${event}`);
         * }
         *
         * socket.onAny(catchAllListener);
         *
         * // remove a specific listener
         * socket.offAny(catchAllListener);
         *
         * // or remove all listeners
         * socket.offAny();
         *
         * @param listener
         */
        offAny(listener) {
            if (!this._anyListeners) {
                return this;
            }
            if (listener) {
                const listeners = this._anyListeners;
                for (let i = 0; i < listeners.length; i++) {
                    if (listener === listeners[i]) {
                        listeners.splice(i, 1);
                        return this;
                    }
                }
            }
            else {
                this._anyListeners = [];
            }
            return this;
        }
        /**
         * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
         * e.g. to remove listeners.
         */
        listenersAny() {
            return this._anyListeners || [];
        }
        /**
         * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
         * callback.
         *
         * Note: acknowledgements sent to the server are not included.
         *
         * @example
         * socket.onAnyOutgoing((event, ...args) => {
         *   console.log(`sent event ${event}`);
         * });
         *
         * @param listener
         */
        onAnyOutgoing(listener) {
            this._anyOutgoingListeners = this._anyOutgoingListeners || [];
            this._anyOutgoingListeners.push(listener);
            return this;
        }
        /**
         * Adds a listener that will be fired when any event is emitted. The event name is passed as the first argument to the
         * callback. The listener is added to the beginning of the listeners array.
         *
         * Note: acknowledgements sent to the server are not included.
         *
         * @example
         * socket.prependAnyOutgoing((event, ...args) => {
         *   console.log(`sent event ${event}`);
         * });
         *
         * @param listener
         */
        prependAnyOutgoing(listener) {
            this._anyOutgoingListeners = this._anyOutgoingListeners || [];
            this._anyOutgoingListeners.unshift(listener);
            return this;
        }
        /**
         * Removes the listener that will be fired when any event is emitted.
         *
         * @example
         * const catchAllListener = (event, ...args) => {
         *   console.log(`sent event ${event}`);
         * }
         *
         * socket.onAnyOutgoing(catchAllListener);
         *
         * // remove a specific listener
         * socket.offAnyOutgoing(catchAllListener);
         *
         * // or remove all listeners
         * socket.offAnyOutgoing();
         *
         * @param [listener] - the catch-all listener (optional)
         */
        offAnyOutgoing(listener) {
            if (!this._anyOutgoingListeners) {
                return this;
            }
            if (listener) {
                const listeners = this._anyOutgoingListeners;
                for (let i = 0; i < listeners.length; i++) {
                    if (listener === listeners[i]) {
                        listeners.splice(i, 1);
                        return this;
                    }
                }
            }
            else {
                this._anyOutgoingListeners = [];
            }
            return this;
        }
        /**
         * Returns an array of listeners that are listening for any event that is specified. This array can be manipulated,
         * e.g. to remove listeners.
         */
        listenersAnyOutgoing() {
            return this._anyOutgoingListeners || [];
        }
        /**
         * Notify the listeners for each packet sent
         *
         * @param packet
         *
         * @private
         */
        notifyOutgoingListeners(packet) {
            if (this._anyOutgoingListeners && this._anyOutgoingListeners.length) {
                const listeners = this._anyOutgoingListeners.slice();
                for (const listener of listeners) {
                    listener.apply(this, packet.data);
                }
            }
        }
    }

    /**
     * Initialize backoff timer with `opts`.
     *
     * - `min` initial timeout in milliseconds [100]
     * - `max` max timeout [10000]
     * - `jitter` [0]
     * - `factor` [2]
     *
     * @param {Object} opts
     * @api public
     */
    function Backoff(opts) {
        opts = opts || {};
        this.ms = opts.min || 100;
        this.max = opts.max || 10000;
        this.factor = opts.factor || 2;
        this.jitter = opts.jitter > 0 && opts.jitter <= 1 ? opts.jitter : 0;
        this.attempts = 0;
    }
    /**
     * Return the backoff duration.
     *
     * @return {Number}
     * @api public
     */
    Backoff.prototype.duration = function () {
        var ms = this.ms * Math.pow(this.factor, this.attempts++);
        if (this.jitter) {
            var rand = Math.random();
            var deviation = Math.floor(rand * this.jitter * ms);
            ms = (Math.floor(rand * 10) & 1) == 0 ? ms - deviation : ms + deviation;
        }
        return Math.min(ms, this.max) | 0;
    };
    /**
     * Reset the number of attempts.
     *
     * @api public
     */
    Backoff.prototype.reset = function () {
        this.attempts = 0;
    };
    /**
     * Set the minimum duration
     *
     * @api public
     */
    Backoff.prototype.setMin = function (min) {
        this.ms = min;
    };
    /**
     * Set the maximum duration
     *
     * @api public
     */
    Backoff.prototype.setMax = function (max) {
        this.max = max;
    };
    /**
     * Set the jitter
     *
     * @api public
     */
    Backoff.prototype.setJitter = function (jitter) {
        this.jitter = jitter;
    };

    class Manager extends Emitter {
        constructor(uri, opts) {
            var _a;
            super();
            this.nsps = {};
            this.subs = [];
            if (uri && "object" === typeof uri) {
                opts = uri;
                uri = undefined;
            }
            opts = opts || {};
            opts.path = opts.path || "/socket.io";
            this.opts = opts;
            installTimerFunctions(this, opts);
            this.reconnection(opts.reconnection !== false);
            this.reconnectionAttempts(opts.reconnectionAttempts || Infinity);
            this.reconnectionDelay(opts.reconnectionDelay || 1000);
            this.reconnectionDelayMax(opts.reconnectionDelayMax || 5000);
            this.randomizationFactor((_a = opts.randomizationFactor) !== null && _a !== void 0 ? _a : 0.5);
            this.backoff = new Backoff({
                min: this.reconnectionDelay(),
                max: this.reconnectionDelayMax(),
                jitter: this.randomizationFactor(),
            });
            this.timeout(null == opts.timeout ? 20000 : opts.timeout);
            this._readyState = "closed";
            this.uri = uri;
            const _parser = opts.parser || parser;
            this.encoder = new _parser.Encoder();
            this.decoder = new _parser.Decoder();
            this._autoConnect = opts.autoConnect !== false;
            if (this._autoConnect)
                this.open();
        }
        reconnection(v) {
            if (!arguments.length)
                return this._reconnection;
            this._reconnection = !!v;
            if (!v) {
                this.skipReconnect = true;
            }
            return this;
        }
        reconnectionAttempts(v) {
            if (v === undefined)
                return this._reconnectionAttempts;
            this._reconnectionAttempts = v;
            return this;
        }
        reconnectionDelay(v) {
            var _a;
            if (v === undefined)
                return this._reconnectionDelay;
            this._reconnectionDelay = v;
            (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMin(v);
            return this;
        }
        randomizationFactor(v) {
            var _a;
            if (v === undefined)
                return this._randomizationFactor;
            this._randomizationFactor = v;
            (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setJitter(v);
            return this;
        }
        reconnectionDelayMax(v) {
            var _a;
            if (v === undefined)
                return this._reconnectionDelayMax;
            this._reconnectionDelayMax = v;
            (_a = this.backoff) === null || _a === void 0 ? void 0 : _a.setMax(v);
            return this;
        }
        timeout(v) {
            if (!arguments.length)
                return this._timeout;
            this._timeout = v;
            return this;
        }
        /**
         * Starts trying to reconnect if reconnection is enabled and we have not
         * started reconnecting yet
         *
         * @private
         */
        maybeReconnectOnOpen() {
            // Only try to reconnect if it's the first time we're connecting
            if (!this._reconnecting &&
                this._reconnection &&
                this.backoff.attempts === 0) {
                // keeps reconnection from firing twice for the same reconnection loop
                this.reconnect();
            }
        }
        /**
         * Sets the current transport `socket`.
         *
         * @param {Function} fn - optional, callback
         * @return self
         * @public
         */
        open(fn) {
            if (~this._readyState.indexOf("open"))
                return this;
            this.engine = new Socket$1(this.uri, this.opts);
            const socket = this.engine;
            const self = this;
            this._readyState = "opening";
            this.skipReconnect = false;
            // emit `open`
            const openSubDestroy = on(socket, "open", function () {
                self.onopen();
                fn && fn();
            });
            const onError = (err) => {
                this.cleanup();
                this._readyState = "closed";
                this.emitReserved("error", err);
                if (fn) {
                    fn(err);
                }
                else {
                    // Only do this if there is no fn to handle the error
                    this.maybeReconnectOnOpen();
                }
            };
            // emit `error`
            const errorSub = on(socket, "error", onError);
            if (false !== this._timeout) {
                const timeout = this._timeout;
                // set timer
                const timer = this.setTimeoutFn(() => {
                    openSubDestroy();
                    onError(new Error("timeout"));
                    socket.close();
                }, timeout);
                if (this.opts.autoUnref) {
                    timer.unref();
                }
                this.subs.push(() => {
                    this.clearTimeoutFn(timer);
                });
            }
            this.subs.push(openSubDestroy);
            this.subs.push(errorSub);
            return this;
        }
        /**
         * Alias for open()
         *
         * @return self
         * @public
         */
        connect(fn) {
            return this.open(fn);
        }
        /**
         * Called upon transport open.
         *
         * @private
         */
        onopen() {
            // clear old subs
            this.cleanup();
            // mark as open
            this._readyState = "open";
            this.emitReserved("open");
            // add new subs
            const socket = this.engine;
            this.subs.push(on(socket, "ping", this.onping.bind(this)), on(socket, "data", this.ondata.bind(this)), on(socket, "error", this.onerror.bind(this)), on(socket, "close", this.onclose.bind(this)), 
            // @ts-ignore
            on(this.decoder, "decoded", this.ondecoded.bind(this)));
        }
        /**
         * Called upon a ping.
         *
         * @private
         */
        onping() {
            this.emitReserved("ping");
        }
        /**
         * Called with data.
         *
         * @private
         */
        ondata(data) {
            try {
                this.decoder.add(data);
            }
            catch (e) {
                this.onclose("parse error", e);
            }
        }
        /**
         * Called when parser fully decodes a packet.
         *
         * @private
         */
        ondecoded(packet) {
            // the nextTick call prevents an exception in a user-provided event listener from triggering a disconnection due to a "parse error"
            nextTick(() => {
                this.emitReserved("packet", packet);
            }, this.setTimeoutFn);
        }
        /**
         * Called upon socket error.
         *
         * @private
         */
        onerror(err) {
            this.emitReserved("error", err);
        }
        /**
         * Creates a new socket for the given `nsp`.
         *
         * @return {Socket}
         * @public
         */
        socket(nsp, opts) {
            let socket = this.nsps[nsp];
            if (!socket) {
                socket = new Socket(this, nsp, opts);
                this.nsps[nsp] = socket;
            }
            else if (this._autoConnect && !socket.active) {
                socket.connect();
            }
            return socket;
        }
        /**
         * Called upon a socket close.
         *
         * @param socket
         * @private
         */
        _destroy(socket) {
            const nsps = Object.keys(this.nsps);
            for (const nsp of nsps) {
                const socket = this.nsps[nsp];
                if (socket.active) {
                    return;
                }
            }
            this._close();
        }
        /**
         * Writes a packet.
         *
         * @param packet
         * @private
         */
        _packet(packet) {
            const encodedPackets = this.encoder.encode(packet);
            for (let i = 0; i < encodedPackets.length; i++) {
                this.engine.write(encodedPackets[i], packet.options);
            }
        }
        /**
         * Clean up transport subscriptions and packet buffer.
         *
         * @private
         */
        cleanup() {
            this.subs.forEach((subDestroy) => subDestroy());
            this.subs.length = 0;
            this.decoder.destroy();
        }
        /**
         * Close the current socket.
         *
         * @private
         */
        _close() {
            this.skipReconnect = true;
            this._reconnecting = false;
            this.onclose("forced close");
        }
        /**
         * Alias for close()
         *
         * @private
         */
        disconnect() {
            return this._close();
        }
        /**
         * Called when:
         *
         * - the low-level engine is closed
         * - the parser encountered a badly formatted packet
         * - all sockets are disconnected
         *
         * @private
         */
        onclose(reason, description) {
            var _a;
            this.cleanup();
            (_a = this.engine) === null || _a === void 0 ? void 0 : _a.close();
            this.backoff.reset();
            this._readyState = "closed";
            this.emitReserved("close", reason, description);
            if (this._reconnection && !this.skipReconnect) {
                this.reconnect();
            }
        }
        /**
         * Attempt a reconnection.
         *
         * @private
         */
        reconnect() {
            if (this._reconnecting || this.skipReconnect)
                return this;
            const self = this;
            if (this.backoff.attempts >= this._reconnectionAttempts) {
                this.backoff.reset();
                this.emitReserved("reconnect_failed");
                this._reconnecting = false;
            }
            else {
                const delay = this.backoff.duration();
                this._reconnecting = true;
                const timer = this.setTimeoutFn(() => {
                    if (self.skipReconnect)
                        return;
                    this.emitReserved("reconnect_attempt", self.backoff.attempts);
                    // check again for the case socket closed in above events
                    if (self.skipReconnect)
                        return;
                    self.open((err) => {
                        if (err) {
                            self._reconnecting = false;
                            self.reconnect();
                            this.emitReserved("reconnect_error", err);
                        }
                        else {
                            self.onreconnect();
                        }
                    });
                }, delay);
                if (this.opts.autoUnref) {
                    timer.unref();
                }
                this.subs.push(() => {
                    this.clearTimeoutFn(timer);
                });
            }
        }
        /**
         * Called upon successful reconnect.
         *
         * @private
         */
        onreconnect() {
            const attempt = this.backoff.attempts;
            this._reconnecting = false;
            this.backoff.reset();
            this.emitReserved("reconnect", attempt);
        }
    }

    /**
     * Managers cache.
     */
    const cache = {};
    function lookup(uri, opts) {
        if (typeof uri === "object") {
            opts = uri;
            uri = undefined;
        }
        opts = opts || {};
        const parsed = url(uri, opts.path || "/socket.io");
        const source = parsed.source;
        const id = parsed.id;
        const path = parsed.path;
        const sameNamespace = cache[id] && path in cache[id]["nsps"];
        const newConnection = opts.forceNew ||
            opts["force new connection"] ||
            false === opts.multiplex ||
            sameNamespace;
        let io;
        if (newConnection) {
            io = new Manager(source, opts);
        }
        else {
            if (!cache[id]) {
                cache[id] = new Manager(source, opts);
            }
            io = cache[id];
        }
        if (parsed.query && !opts.query) {
            opts.query = parsed.queryKey;
        }
        return io.socket(parsed.path, opts);
    }
    // so that "lookup" can be used both as a function (e.g. `io(...)`) and as a
    // namespace (e.g. `io.connect(...)`), for backward compatibility
    Object.assign(lookup, {
        Manager,
        Socket,
        io: lookup,
        connect: lookup,
    });

    var index = /*#__PURE__*/Object.freeze({
        __proto__: null,
        Manager: Manager,
        NodeWebSocket: WS,
        NodeXHR: XHR,
        Socket: Socket,
        WebSocket: WS,
        WebTransport: WT,
        XHR: XHR,
        connect: lookup,
        default: lookup,
        io: lookup
    });

    exports.AI = AI;
    exports.Auth = Auth;
    exports.AuthChangeEvent = AuthChangeEvent;
    exports.Database = Database;
    exports.Emails = Emails;
    exports.Functions = Functions;
    exports.HttpClient = HttpClient;
    exports.InsForgeClient = InsForgeClient;
    exports.InsForgeError = InsForgeError;
    exports.Logger = Logger;
    exports.Payments = Payments;
    exports.Realtime = Realtime;
    exports.Storage = Storage;
    exports.StorageBucket = StorageBucket;
    exports.createAdminClient = createAdminClient;
    exports.createClient = createClient;
    exports.default = src_default;

    Object.defineProperty(exports, '__esModule', { value: true });

    return exports;

})({});
