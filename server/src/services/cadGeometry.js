const booleanTypes = new Set(["union", "difference", "intersection", "hull"]);
const maxNodes = 64;
const maxDepth = 12;
const maxCoordinateMm = 250;

export class CadGeometryError extends Error {
  constructor(message) {
    super(message);
    this.name = "CadGeometryError";
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  return isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key));
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function validateVector(value, { minimum = -maxCoordinateMm, maximum = maxCoordinateMm } = {}) {
  return Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => finiteNumber(part) && part >= minimum && part <= maximum);
}

function combineBounds(bounds) {
  return {
    minimum: [0, 1, 2].map((axis) => Math.min(...bounds.map((bound) => bound.minimum[axis]))),
    maximum: [0, 1, 2].map((axis) => Math.max(...bounds.map((bound) => bound.maximum[axis])))
  };
}

function rotatePoint(point, angles) {
  let [x, y, z] = point;
  const [rx, ry, rz] = angles.map((angle) => angle * Math.PI / 180);
  let nextY = y * Math.cos(rx) - z * Math.sin(rx);
  let nextZ = y * Math.sin(rx) + z * Math.cos(rx);
  y = nextY;
  z = nextZ;
  let nextX = x * Math.cos(ry) + z * Math.sin(ry);
  nextZ = -x * Math.sin(ry) + z * Math.cos(ry);
  x = nextX;
  z = nextZ;
  nextX = x * Math.cos(rz) - y * Math.sin(rz);
  nextY = x * Math.sin(rz) + y * Math.cos(rz);
  return [nextX, nextY, z];
}

function rotateBounds(bounds, angles) {
  const points = [];
  for (const x of [bounds.minimum[0], bounds.maximum[0]]) {
    for (const y of [bounds.minimum[1], bounds.maximum[1]]) {
      for (const z of [bounds.minimum[2], bounds.maximum[2]]) {
        points.push(rotatePoint([x, y, z], angles));
      }
    }
  }
  return {
    minimum: [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis]))),
    maximum: [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])))
  };
}

function getBounds(node) {
  if (node.type === "cube") {
    return {
      minimum: node.center ? node.size.map((size) => -size / 2) : [0, 0, 0],
      maximum: node.center ? node.size.map((size) => size / 2) : [...node.size]
    };
  }
  if (node.type === "cylinder") {
    const halfHeight = node.center ? node.height / 2 : 0;
    return {
      minimum: [-node.radius, -node.radius, -halfHeight],
      maximum: [node.radius, node.radius, node.height - halfHeight]
    };
  }
  if (node.type === "sphere") {
    return {
      minimum: [-node.radius, -node.radius, -node.radius],
      maximum: [node.radius, node.radius, node.radius]
    };
  }
  if (node.type === "translate") {
    const bounds = getBounds(node.child);
    return {
      minimum: bounds.minimum.map((value, axis) => value + node.offset[axis]),
      maximum: bounds.maximum.map((value, axis) => value + node.offset[axis])
    };
  }
  if (node.type === "rotate") {
    return rotateBounds(getBounds(node.child), node.angles);
  }

  const children = node.children.map(getBounds);
  if (node.type === "difference") return children[0];
  if (node.type === "intersection") {
    const bounds = {
      minimum: [0, 1, 2].map((axis) =>
        Math.max(...children.map((child) => child.minimum[axis]))
      ),
      maximum: [0, 1, 2].map((axis) =>
        Math.min(...children.map((child) => child.maximum[axis]))
      )
    };
    if (bounds.minimum.some((value, axis) => value >= bounds.maximum[axis])) {
      throw new CadGeometryError("The generated geometry has an empty intersection.");
    }
    return bounds;
  }
  return combineBounds(children);
}

export function validateCadGeometry(geometry, dimensionsMm) {
  if (
    !dimensionsMm ||
    !["width", "depth", "height"].every((axis) =>
      finiteNumber(dimensionsMm[axis]) &&
      dimensionsMm[axis] >= 30 &&
      dimensionsMm[axis] <= maxCoordinateMm
    )
  ) {
    throw new CadGeometryError("The requested model dimensions are invalid.");
  }

  let nodeCount = 0;
  function visit(node, depth) {
    nodeCount += 1;
    if (nodeCount > maxNodes || depth > maxDepth || !isRecord(node) || typeof node.type !== "string") {
      throw new CadGeometryError("The generated geometry is too complex or has an invalid node.");
    }

    if (node.type === "cube") {
      if (
        !hasExactKeys(node, ["type", "size", "center"]) ||
        !validateVector(node.size, { minimum: 0.1, maximum: maxCoordinateMm }) ||
        typeof node.center !== "boolean"
      ) {
        throw new CadGeometryError("The generated cube has invalid dimensions.");
      }
      return {
        type: node.type,
        size: [...node.size],
        center: node.center
      };
    }
    if (node.type === "cylinder") {
      if (
        !hasExactKeys(node, ["type", "height", "radius", "center", "facets"]) ||
        !finiteNumber(node.height) ||
        node.height < 0.1 ||
        node.height > maxCoordinateMm ||
        !finiteNumber(node.radius) ||
        node.radius < 0.1 ||
        node.radius > maxCoordinateMm / 2 ||
        typeof node.center !== "boolean" ||
        !Number.isInteger(node.facets) ||
        node.facets < 8 ||
        node.facets > 32
      ) {
        throw new CadGeometryError("The generated cylinder has invalid dimensions.");
      }
      return { ...node };
    }
    if (node.type === "sphere") {
      if (
        !hasExactKeys(node, ["type", "radius", "facets"]) ||
        !finiteNumber(node.radius) ||
        node.radius < 0.1 ||
        node.radius > maxCoordinateMm / 2 ||
        !Number.isInteger(node.facets) ||
        node.facets < 8 ||
        node.facets > 32
      ) {
        throw new CadGeometryError("The generated sphere has invalid dimensions.");
      }
      return { ...node };
    }
    if (node.type === "translate" || node.type === "rotate") {
      const field = node.type === "translate" ? "offset" : "angles";
      if (
        !hasExactKeys(node, ["type", field, "child"]) ||
        !validateVector(node[field], {
          minimum: node.type === "translate" ? -maxCoordinateMm : -360,
          maximum: node.type === "translate" ? maxCoordinateMm : 360
        })
      ) {
        throw new CadGeometryError(`The generated ${node.type} transform is invalid.`);
      }
      return {
        type: node.type,
        [field]: [...node[field]],
        child: visit(node.child, depth + 1)
      };
    }
    if (booleanTypes.has(node.type)) {
      if (
        !hasExactKeys(node, ["type", "children"]) ||
        !Array.isArray(node.children) ||
        node.children.length < 2 ||
        node.children.length > 12
      ) {
        throw new CadGeometryError(`The generated ${node.type} operation needs 2 to 12 shapes.`);
      }
      return {
        type: node.type,
        children: node.children.map((child) => visit(child, depth + 1))
      };
    }
    throw new CadGeometryError("The generated geometry uses an unsupported CAD operation.");
  }

  const validated = visit(geometry, 1);
  const bounds = getBounds(validated);
  const minimum = [0, 0, 0];
  const maximum = [dimensionsMm.width, dimensionsMm.depth, dimensionsMm.height];
  if (
    bounds.minimum.some((value, axis) =>
      value < minimum[axis] - 0.01 ||
      bounds.maximum[axis] > maximum[axis] + 0.01 ||
      bounds.maximum[axis] - value < 0.5
    )
  ) {
    throw new CadGeometryError("The generated model does not fit inside the requested size.");
  }
  return validated;
}
