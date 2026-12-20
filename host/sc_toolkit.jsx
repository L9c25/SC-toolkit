/*
 * SC Toolkit — After Effects ExtendScript Host Engine
 * Merges:
 *  1. Heroes (12 calibrated Deadlock hero masks + Stroke)
 *  2. Score (2 calibrated Deadlock score masks + Stroke)
 *  3. Item (Item Zoom + Stroke Start/End synced to Scale speed via Zoom slider)
 *  4. Minimap Zoom (full Minimap_Zoom.jsx logic + saved custom mask support)
 *  5. Ability Highlight (full Deadlock_Ability_Highlight.jsx logic + Set Out at Playhead)
 */

var SCToolkit = (function () {
    // =========================================================================
    //  Helpers
    // =========================================================================
    function esc(s) {
        return String(s)
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n");
    }

    function resultJson(ok, msg, extra) {
        var parts = ['"ok":' + (ok ? "true" : "false"), '"msg":"' + esc(msg || "") + '"'];
        if (extra) {
            for (var k in extra) {
                if (extra.hasOwnProperty(k)) {
                    var v = extra[k];
                    if (typeof v === "boolean") {
                        parts.push('"' + esc(k) + '":' + (v ? "true" : "false"));
                    } else if (typeof v === "number") {
                        parts.push('"' + esc(k) + '":' + (isFinite(v) ? String(v) : "0"));
                    } else {
                        parts.push('"' + esc(k) + '":"' + esc(v) + '"');
                    }
                }
            }
        }
        return "{" + parts.join(",") + "}";
    }

    function trimStr(s) {
        return String(s).replace(/^\s+|\s+$/g, "");
    }

    function parseHexRGB(hexStr) {
        var clean = trimStr(hexStr || "#FFFFFF").replace(/^#/, "");
        if (clean.length === 3) {
            clean = clean.charAt(0) + clean.charAt(0) +
                    clean.charAt(1) + clean.charAt(1) +
                    clean.charAt(2) + clean.charAt(2);
        }
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
            return [1, 1, 1];
        }
        return [
            parseInt(clean.substring(0, 2), 16) / 255,
            parseInt(clean.substring(2, 4), 16) / 255,
            parseInt(clean.substring(4, 6), 16) / 255
        ];
    }

    function scalePts(arr, sx, sy) {
        var out = [];
        for (var i = 0; i < arr.length; i++) {
            out.push([arr[i][0] * sx, arr[i][1] * sy]);
        }
        return out;
    }

    function addSlider(layer, name, val) {
        var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        fx.name = name;
        fx.property(1).setValue(val);
        return fx;
    }

    function transformProp(layer, prop) {
        return layer.property("ADBE Transform Group").property(prop);
    }

    function applyStrokeSafe(ep, strokeOpts) {
        var st = ep.addProperty("ADBE Stroke");
        if (!st) return null;
        try { st.property(2).setValue(1); } catch (s1) {}                             // All Masks = ON
        try { st.property(3).setValue(0); } catch (s2) {}                             // Stroke Sequentially = OFF
        try { st.property(4).setValue(parseHexRGB(strokeOpts.color)); } catch (s3) {} // Color [R, G, B]
        try { st.property(5).setValue(strokeOpts.brushSize); } catch (s4) {}          // Brush Size
        try {
            var hp = st.property(6);                                                  // Brush Hardness
            var hv = strokeOpts.hardness;
            if (hp.hasMin && hv < hp.minValue) hv = hp.minValue;
            if (hp.hasMax && hv > hp.maxValue) hv = hp.maxValue;
            hp.setValue(hv);
        } catch (s5) {}
        if (strokeOpts.paintStyle && strokeOpts.paintStyle !== 1) {
            try { st.property(11).setValue(strokeOpts.paintStyle); } catch (s6) {}
        }
        return st;
    }

    function deselectAll(comp) {
        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            if (!lyr.locked) lyr.selected = false;
        }
    }

    // =========================================================================
    //  1. HEROES (12 masks, base 2560x1440)
    // =========================================================================
    var BASE_W = 2560;
    var BASE_H = 1440;

    var HERO_MASKS = [
        {
            id: 1, name: "1",
            vertices: [[549.121, 0.3237], [445.4418, -0.0462], [445.4418, 79.2758], [453.9655, 104.0588], [473.7473, 121.7535], [474.111, 159.2308], [521.1506, 158.9189], [521.0125, 122.7692], [541.919, 103.0715], [549.0748, 79.5391]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9898, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5102, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 2, name: "2",
            vertices: [[668.1218, 1.7804], [564.4426, 1.4105], [564.4426, 80.7324], [572.9663, 105.5155], [592.748, 123.2102], [593.121, 159.3219], [640.1271, 159.4391], [640.0133, 124.2259], [660.9198, 104.5281], [668.0756, 80.9958]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9898, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5102, 13.6078], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 3, name: "3",
            vertices: [[785.6942, 1.1373], [682.015, 0.7673], [682.015, 80.0893], [690.5387, 104.8723], [710.3204, 122.5671], [710.7432, 159.6385], [757.7238, 159.7324], [757.5857, 123.5828], [778.4922, 103.885], [785.6479, 80.3527]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9898, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5102, 13.6078], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 4, name: "4",
            vertices: [[901.3861, 0.3237], [797.7069, -0.0462], [797.7069, 79.2758], [806.2306, 104.0588], [826.0123, 121.7535], [826.3826, 158.9187], [873.4156, 158.9189], [873.2776, 122.7692], [894.1841, 103.0714], [901.3398, 79.5391]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9898, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5102, 13.6078], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 5, name: "5",
            vertices: [[1019.312, 0.3237], [915.6328, -0.0462], [915.6328, 79.2758], [924.1565, 104.0588], [946.1836, 123.6266], [946.5679, 158.9189], [991.3416, 158.9189], [991.2035, 122.7692], [1012.11, 103.0714], [1019.2657, 79.5391]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9898, -10.3922], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5102, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 6, name: "6",
            vertices: [[1136.5137, 0.3237], [1032.8345, -0.0462], [1032.8345, 79.2758], [1041.3582, 104.0588], [1063.3853, 123.6266], [1063.7695, 158.9189], [1108.5432, 158.9189], [1108.4052, 122.7692], [1129.3116, 103.0714], [1136.4674, 79.5391]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3922], [0, 0], [0, 0], [0, 0], [0, 0], [-8.2767, 11.5952], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [5.89, -9.5715], [0, 0]]
        },
        {
            id: 7, name: "7",
            vertices: [[1526.0112, 0.4741], [1422.6108, 0.1396], [1422.5576, 80.033], [1433.304, 104.7995], [1453.0857, 122.4942], [1453.4492, 159.9715], [1497.08, 159.614], [1496.942, 123.4643], [1521.5905, 92.0897], [1522.1896, 72.1317], [1531.9331, 37.5401], [1525.8163, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4406, -12.0759], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 8, name: "8",
            vertices: [[1643.6779, 0.4741], [1540.2776, 0.1396], [1540.2244, 80.033], [1550.9707, 104.7995], [1570.7524, 122.4942], [1571.116, 159.9715], [1614.7466, 159.614], [1614.6086, 123.4643], [1639.2571, 92.0897], [1639.8562, 72.1317], [1649.5997, 37.5401], [1643.4829, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4406, -12.0759], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 9, name: "9",
            vertices: [[1761.3445, 0.4741], [1657.9441, 0.1396], [1657.8909, 80.033], [1668.6372, 104.7995], [1688.4189, 122.4942], [1688.7825, 159.9715], [1732.4132, 159.614], [1732.2753, 123.4643], [1756.9237, 92.0897], [1757.5228, 72.1317], [1767.2664, 37.5401], [1761.1495, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4406, -12.0759], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 10, name: "10",
            vertices: [[1877.4634, 0.4741], [1774.063, 0.1396], [1774.0098, 80.033], [1784.7561, 104.7995], [1804.5378, 122.4942], [1804.9014, 159.9715], [1848.5321, 159.614], [1848.3942, 123.4643], [1873.0426, 92.0897], [1873.6417, 72.1317], [1883.3853, 37.5401], [1877.2684, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4406, -12.0759], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 11, name: "11",
            vertices: [[1995.4551, 0.4741], [1892.0547, 0.1396], [1892.0015, 80.033], [1902.7478, 104.7995], [1922.5295, 122.4942], [1922.8931, 159.9715], [1966.5238, 159.614], [1966.3859, 123.4643], [1991.0343, 92.0897], [1991.6334, 72.1317], [2001.377, 37.5401], [1995.2601, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4406, -12.0759], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 12, name: "12",
            vertices: [[2112.9785, 0.4741], [2009.5782, 0.1396], [2009.525, 80.033], [2020.2714, 104.7995], [2040.0531, 122.4942], [2040.4166, 159.9715], [2084.0474, 159.614], [2083.9094, 123.4643], [2108.5579, 92.0897], [2109.157, 72.1317], [2118.9004, 37.5401], [2112.7837, 37.6149]],
            inTangents: [[0, 0], [0, 0], [0, 0], [-6.9897, -10.3921], [0, 0], [0, 0], [0, 0], [0, 0], [-3.2012, 18.2024], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [11.5103, 13.6079], [0, 0], [0, 0], [0, 0], [0, 0], [0.4404, -12.0759], [0, 0], [0, 0], [0, 0]]
        }
    ];

    function duplicateWithPresets(src, presets, opts, maskPrefix) {
        var z = src.duplicate();
        var ids = [];
        for (var k = 0; k < presets.length; k++) ids.push(presets[k].name);
        var suffix = (ids.length === 1) ? (" [" + ids[0] + "]") : (" [" + ids.join(",") + "]");
        z.name = src.name + suffix;
        z.enabled = true;
        if (opts.muteAudio && z.hasAudio) z.audioEnabled = false;

        var ep = z.property("ADBE Effect Parade");
        if (ep) {
            for (var e = ep.numProperties; e >= 1; e--) {
                if (ep.property(e).matchName === "ADBE Stroke") ep.property(e).remove();
            }
        }
        var mp = z.property("ADBE Mask Parade");
        if (mp) {
            for (var m = mp.numProperties; m >= 1; m--) mp.property(m).remove();
        }

        // Stroke BEFORE masks (AE 2026 safe order)
        if (opts.applyStroke && ep) {
            applyStrokeSafe(ep, opts.stroke);
        }

        var sx = 1, sy = 1;
        if (opts.adaptResolution && z.width > 0 && z.height > 0) {
            sx = z.width / BASE_W;
            sy = z.height / BASE_H;
        }

        for (var i = 0; i < presets.length; i++) {
            var p = presets[i];
            var shape = new Shape();
            shape.vertices = scalePts(p.vertices, sx, sy);
            shape.inTangents = scalePts(p.inTangents, sx, sy);
            shape.outTangents = scalePts(p.outTangents, sx, sy);
            shape.closed = true;

            var mask = mp.addProperty("ADBE Mask Atom");
            mask.name = (maskPrefix ? maskPrefix + " " : "") + p.name;
            mask.property("ADBE Mask Shape").setValue(shape);
        }
        return z;
    }

    function applyHeroes(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        var sel = comp.selectedLayers;
        if (!sel || sel.length === 0) {
            return resultJson(false, "Select at least one gameplay layer.");
        }
        var chosen = [];
        for (var i = 0; i < opts.ids.length; i++) {
            var idx = Number(opts.ids[i]) - 1;
            if (idx >= 0 && idx < HERO_MASKS.length) chosen.push(HERO_MASKS[idx]);
        }
        if (chosen.length === 0) {
            return resultJson(false, "Select at least 1 hero mask.");
        }
        var targets = [];
        for (var s = 0; s < sel.length; s++) {
            if (sel[s] instanceof AVLayer) targets.push(sel[s]);
        }
        if (targets.length === 0) {
            return resultJson(false, "No valid video/image layer selected.");
        }

        var created = [];
        var errMsg = null;
        app.beginUndoGroup("SC Toolkit - Heroes");
        try {
            for (var t = 0; t < targets.length; t++) {
                if (opts.separateLayers) {
                    for (var m = chosen.length - 1; m >= 0; m--) {
                        created.push(duplicateWithPresets(targets[t], [chosen[m]], opts, "Hero"));
                    }
                } else {
                    created.push(duplicateWithPresets(targets[t], chosen, opts, "Hero"));
                }
            }
            deselectAll(comp);
            for (var c = 0; c < created.length; c++) {
                if (!created[c].locked) created[c].selected = true;
            }
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "Created " + created.length + " copy(ies) with " + chosen.length + " mask(s).");
    }

    // =========================================================================
    //  2. SCORE (2 masks, base 2560x1440)
    // =========================================================================
    var SCORE_MASKS = [
        {
            id: 1, name: "Left Score",
            vertices: [[1274.2059, 59.2381], [1273.8351, 105.3196], [1129.7142, 105.9048], [1129.4755, 59.1497]],
            inTangents: [[0, 0], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [0, 0]]
        },
        {
            id: 2, name: "Right Score",
            vertices: [[1286.245, 59.2593], [1286.6057, 105.2078], [1427.4824, 105.3361], [1427.2952, 60.0165]],
            inTangents: [[0, 0], [0, 0], [0, 0], [0, 0]],
            outTangents: [[0, 0], [0, 0], [0, 0], [0, 0]]
        }
    ];

    function applyScore(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        var sel = comp.selectedLayers;
        if (!sel || sel.length === 0) {
            return resultJson(false, "Select at least one gameplay layer.");
        }
        var chosen = [];
        if (opts.left) chosen.push(SCORE_MASKS[0]);
        if (opts.right) chosen.push(SCORE_MASKS[1]);
        if (chosen.length === 0) {
            return resultJson(false, "Select Left Score and/or Right Score.");
        }
        var targets = [];
        for (var s = 0; s < sel.length; s++) {
            if (sel[s] instanceof AVLayer) targets.push(sel[s]);
        }
        if (targets.length === 0) {
            return resultJson(false, "No valid video/image layer selected.");
        }

        var created = [];
        var errMsg = null;
        app.beginUndoGroup("SC Toolkit - Score");
        try {
            for (var t = 0; t < targets.length; t++) {
                created.push(duplicateWithPresets(targets[t], chosen, opts, ""));
            }
            deselectAll(comp);
            for (var c = 0; c < created.length; c++) {
                if (!created[c].locked) created[c].selected = true;
            }
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "Created " + created.length + " Score copy(ies).");
    }

    // =========================================================================
    //  3. ITEM ZOOM (mask + scale + Stroke Start/End synced to Scale speed)
    // =========================================================================
    var ITEM_V = [
        [533.7723, 1142.46],
        [16.856, 1142.46],
        [16.856, 1427.1385],
        [533.7723, 1427.1385]
    ];
    var ITEM_Z = [[0, 0], [0, 0], [0, 0], [0, 0]];
    var ITEM_ANCHOR_X = 16.856;
    var ITEM_ANCHOR_Y = 1427.1385;

    function applyItemZoom(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        if (comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select the gameplay layer (exactly one).");
        }
        var src = comp.selectedLayers[0];
        if (!(src instanceof AVLayer) || src.threeDLayer) {
            return resultJson(false, "Select a 2D footage or precomp layer with the gameplay.");
        }

        var fd = comp.frameDuration;
        var t0 = opts.trimToAnim ? comp.time : src.inPoint;
        var tIn = t0 + opts.inFrames * fd;
        var tHoldEnd = tIn + opts.holdSec;
        var tEnd = tHoldEnd + opts.outFrames * fd;

        var sx = (src.width > 0) ? (src.width / BASE_W) : 1;
        var sy = (src.height > 0) ? (src.height / BASE_H) : 1;
        var anchorX = ITEM_ANCHOR_X * sx;
        var anchorY = ITEM_ANCHOR_Y * sy;

        var errMsg = null;
        app.beginUndoGroup("SC Toolkit - Item Zoom");
        try {
            var dim = null;
            if (opts.dim > 0) {
                dim = comp.layers.addSolid([0, 0, 0], "Item Dim", comp.width, comp.height, comp.pixelAspect);
                dim.moveBefore(src);
                dim.inPoint = t0;
                dim.outPoint = opts.trimToAnim ? tEnd : src.outPoint;
            }

            var z = src.duplicate();
            z.name = "Item Zoom";
            if (dim) {
                z.moveBefore(dim);
            } else if (z.index !== src.index - 1) {
                z.moveBefore(src);
            }
            z.enabled = true;
            if (opts.trimToAnim) {
                z.inPoint = t0;
                z.outPoint = tEnd;
            }
            if (opts.muteAudio && z.hasAudio) z.audioEnabled = false;

            var ep = z.property("ADBE Effect Parade");
            for (var e = ep.numProperties; e >= 1; e--) ep.property(e).remove();
            var mp = z.property("ADBE Mask Parade");
            for (var m = mp.numProperties; m >= 1; m--) mp.property(m).remove();

            addSlider(z, "Zoom", 0);
            addSlider(z, "Enlarge %", opts.enlarge);
            var tp = ep.addProperty("ADBE Point Control");
            tp.name = "Position Offset";
            tp.property(1).setValue([0, 0]);
            var cb = ep.addProperty("ADBE Checkbox Control");
            cb.name = "Outline";
            cb.property(1).setValue(opts.outline ? 1 : 0);
            addSlider(z, "Outline Width", opts.outlineWidth);
            addSlider(z, "Background Dim %", opts.dim);
            var lc = ep.addProperty("ADBE Layer Control");
            lc.name = "Source Layer";
            lc.property(1).setValue(src.index);

            // Stroke BEFORE mask (AE 2026 safe order)
            var st = ep.addProperty("ADBE Stroke");
            if (st) {
                try { st.property(2).setValue(1); } catch (s1) {}
                try { st.property(3).setValue(0); } catch (s2) {}
                try { st.property(4).setValue(parseHexRGB(opts.color)); } catch (s3) {}
                try {
                    var hp = st.property(6);
                    var hv = opts.hardness;
                    if (hp.hasMin && hv < hp.minValue) hv = hp.minValue;
                    if (hp.hasMax && hv > hp.maxValue) hv = hp.maxValue;
                    hp.setValue(hv);
                } catch (s4) {}
                try {
                    st.property(5).expression =
                        'var L = effect("Source Layer")("Layer");\n' +
                        'var baseS = Math.max(L.transform.scale[0], 0.01);\n' +
                        'var curS = Math.max(transform.scale[0], 0.01);\n' +
                        'Math.max(0.1, effect("Outline Width")("Slider") * (baseS / curS));';
                } catch (s5) {}
                try {
                    st.property(7).expression =
                        'var z = effect("Zoom")("Slider");\n' +
                        '(effect("Outline")("Checkbox") == 1 && z > 0.1) ? value : 0;';
                } catch (s6) {}
                try {
                    st.property(8).expression =
                        'var zp = effect("Zoom")("Slider");\n' +
                        'var z = clamp(zp.value, 0, 100);\n' +
                        'var tMid = zp.numKeys >= 4 ? (zp.key(2).time + zp.key(3).time) / 2\n' +
                        '         : (zp.numKeys >= 3 ? zp.key(2).time : 1e9);\n' +
                        'time <= tMid ? (100 - z) : 0;';
                } catch (s7) {}
                try {
                    st.property(9).expression =
                        'var zp = effect("Zoom")("Slider");\n' +
                        'var z = clamp(zp.value, 0, 100);\n' +
                        'var tMid = zp.numKeys >= 4 ? (zp.key(2).time + zp.key(3).time) / 2\n' +
                        '         : (zp.numKeys >= 3 ? zp.key(2).time : 1e9);\n' +
                        'time <= tMid ? 100 : z;';
                } catch (s8) {}
            }

            var shape = new Shape();
            shape.vertices = scalePts(ITEM_V, sx, sy);
            shape.inTangents = scalePts(ITEM_Z, sx, sy);
            shape.outTangents = scalePts(ITEM_Z, sx, sy);
            shape.closed = true;

            var mask = mp.addProperty("ADBE Mask Atom");
            mask.name = "Item";
            mask.property("ADBE Mask Shape").setValue(shape);

            var tr = z.property("ADBE Transform Group");
            var ap = tr.property("ADBE Anchor Point");
            while (ap.numKeys > 0) ap.removeKey(1);
            ap.expression = "";
            ap.setValue([anchorX, anchorY]);

            tr.property("ADBE Position").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'L.toComp(anchorPoint) + effect("Position Offset")("Point") * z;';

            tr.property("ADBE Scale").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'var base = L.transform.scale;\n' +
                'var k = linear(z, 0, 1, 1, effect("Enlarge %")("Slider") / 100);\n' +
                '[base[0] * k, base[1] * k];';

            tr.property("ADBE Rotate Z").expression = 'effect("Source Layer")("Layer").transform.rotation;';
            tr.property("ADBE Opacity").expression = 'effect("Source Layer")("Layer").transform.opacity;';

            if (dim) {
                var lk = dim.property("ADBE Effect Parade").addProperty("ADBE Layer Control");
                lk.name = "Zoom Layer";
                lk.property(1).setValue(z.index);
                dim.property("ADBE Transform Group").property("ADBE Opacity").expression =
                    'try {\n' +
                    '  var Z = effect("Zoom Layer")("Layer");\n' +
                    '  Z.effect("Zoom")("Slider") / 100 * Z.effect("Background Dim %")("Slider");\n' +
                    '} catch (e) { 0; }';
            }

            var zs = z.property("ADBE Effect Parade").property("Zoom").property(1);
            zs.setValueAtTime(t0, 0);
            zs.setValueAtTime(tIn, 100);
            if (opts.holdSec > 0) zs.setValueAtTime(tHoldEnd, 100);
            zs.setValueAtTime(tEnd, 0);

            var easeSoft = [new KeyframeEase(0, 33.33)];
            var easePeak = [new KeyframeEase(0, 95)];
            if (zs.numKeys === 4) {
                for (var k = 1; k <= 4; k++) zs.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER);
                zs.setTemporalEaseAtKey(1, easeSoft, easeSoft);
                zs.setTemporalEaseAtKey(2, easePeak, easeSoft);
                zs.setTemporalEaseAtKey(3, easeSoft, easePeak);
                zs.setTemporalEaseAtKey(4, easeSoft, easeSoft);
            } else {
                var easeMid = [new KeyframeEase(0, 80)];
                for (var k3 = 1; k3 <= zs.numKeys; k3++) {
                    zs.setInterpolationTypeAtKey(k3, KeyframeInterpolationType.BEZIER);
                    zs.setTemporalEaseAtKey(k3, easeMid, easeMid);
                }
            }

            deselectAll(comp);
            z.selected = true;
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "Created Item Zoom (edit Zoom keyframes to adjust speed).");
    }

    // =========================================================================
    //  4. MINIMAP ZOOM (exact Minimap_Zoom.jsx logic & saved mask file)
    // =========================================================================
    var MAP_REF_W = 1920, MAP_REF_H = 1080;
    var MAP_V   = [[1724,642.75],[1683,665],[1513.25,831.75],[1628.5,1026.12],[1630,1026.75],[1673.25,1061],[1717.12,1039.5],[1888,851],[1770.12,677.625]];
    var MAP_IN  = [[34,0],[0,0],[22.25,-156.75],[-98.5,-45.625],[0,0],[-30.069,-0.939],[0,0],[-2.5,171.5],[0,0]];
    var MAP_OUT = [[-29.875,0],[0,0],[-8.439,59.451],[0.191,0.027],[0,0],[32,1],[0,0],[1.851,-127.002],[0,0]];
    var MAP_SAVE_FILE = new File(Folder.userData.fsName + "/MinimapZoom/minimap_mask.json");

    function ptsToStr(a) {
        var o = [];
        for (var i = 0; i < a.length; i++) o.push("[" + a[i][0] + "," + a[i][1] + "]");
        return "[" + o.join(",") + "]";
    }

    function loadSavedMapMask() {
        if (!MAP_SAVE_FILE.exists) return null;
        try {
            MAP_SAVE_FILE.encoding = "UTF-8";
            MAP_SAVE_FILE.open("r");
            var txt = MAP_SAVE_FILE.read();
            MAP_SAVE_FILE.close();
            var d = eval("(" + txt + ")");
            if (d && d.V && d.V.length > 2) return d;
        } catch (e) {}
        return null;
    }

    function currentMapMask() {
        var d = loadSavedMapMask();
        if (d) return d;
        return { refW: MAP_REF_W, refH: MAP_REF_H, V: MAP_V, I: MAP_IN, O: MAP_OUT, expansion: 0, feather: 2, builtIn: true };
    }

    function maskRightBottom(V, I, O) {
        var maxX = -1e9, maxY = -1e9, n = V.length;
        for (var i = 0; i < n; i++) {
            var p0 = V[i], p3 = V[(i + 1) % n];
            var p1 = [p0[0] + O[i][0], p0[1] + O[i][1]];
            var p2 = [p3[0] + I[(i + 1) % n][0], p3[1] + I[(i + 1) % n][1]];
            for (var k = 0; k <= 20; k++) {
                var t = k / 20, u = 1 - t;
                var x = u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0];
                var y = u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1];
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
            }
        }
        return [maxX, maxY];
    }

    function getMapMaskStatus() {
        var saved = loadSavedMapMask() !== null;
        return resultJson(true, saved ? "Using: your saved mask" : "Using: built-in mask", { saved: saved });
    }

    function saveMapMask() {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select the one layer that has the corrected map mask.");
        }
        var layer = comp.selectedLayers[0];
        var mp = layer.property("ADBE Mask Parade");
        if (!mp || mp.numProperties === 0) {
            return resultJson(false, "That layer has no mask.");
        }
        var m = mp.property("Minimap") || mp.property(1);
        var sh = m.property("ADBE Mask Shape").valueAtTime(comp.time, false);
        var fe = m.property("ADBE Mask Feather").valueAtTime(comp.time, false);
        var ex = m.property("ADBE Mask Offset").valueAtTime(comp.time, false);
        var txt = "{\n" +
            '"refW": ' + layer.width + ', "refH": ' + layer.height + ",\n" +
            '"expansion": ' + ex + ', "feather": ' + fe[0] + ",\n" +
            '"V": ' + ptsToStr(sh.vertices) + ",\n" +
            '"I": ' + ptsToStr(sh.inTangents) + ",\n" +
            '"O": ' + ptsToStr(sh.outTangents) + "\n}\n";
        try {
            if (!MAP_SAVE_FILE.parent.exists) MAP_SAVE_FILE.parent.create();
            MAP_SAVE_FILE.encoding = "UTF-8";
            MAP_SAVE_FILE.open("w");
            MAP_SAVE_FILE.write(txt);
            MAP_SAVE_FILE.close();
        } catch (e) {
            return resultJson(false, "Could not save the mask: " + e.toString());
        }
        return resultJson(true, "Mask saved (" + sh.vertices.length + " points" + (ex ? ", expansion " + ex : "") + "). New zooms will use it.", { saved: true });
    }

    function resetMapMask() {
        try {
            if (MAP_SAVE_FILE.exists) MAP_SAVE_FILE.remove();
        } catch (e) {
            return resultJson(false, "Could not remove saved mask: " + e.toString());
        }
        return resultJson(true, "Using: built-in mask", { saved: false });
    }

    function zoomMap(opts) {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        if (comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select the gameplay layer (exactly one).");
        }
        var src = comp.selectedLayers[0];
        if (!(src instanceof AVLayer) || src.threeDLayer) {
            return resultJson(false, "Select a 2D footage or precomp layer with the gameplay.");
        }

        var fd = comp.frameDuration;
        var t0 = comp.time;
        var tIn = t0 + opts.inFrames * fd;
        var tHoldEnd = tIn + opts.holdSec;
        var tEnd = tHoldEnd + opts.outFrames * fd;

        var MK = currentMapMask();
        var sx = src.width / MK.refW, sy = src.height / MK.refH;
        var rb = maskRightBottom(MK.V, MK.I, MK.O);
        var anchorX = (rb[0] + MK.expansion) * sx;
        var anchorY = (rb[1] + MK.expansion) * sy;
        var srcPAR = (src.source && src.source.pixelAspect) ? src.source.pixelAspect : comp.pixelAspect;

        var errMsg = null;
        app.beginUndoGroup("Minimap Zoom");
        try {
            var dim = comp.layers.addSolid([0, 0, 0], "Minimap Dim", comp.width, comp.height, comp.pixelAspect);
            dim.moveBefore(src);
            dim.inPoint = t0;
            dim.outPoint = tEnd;

            var cover = comp.layers.addSolid([0.06, 0.06, 0.06], "Minimap Cover", src.width, src.height, srcPAR);
            cover.moveBefore(dim);
            cover.inPoint = t0;
            cover.outPoint = tEnd;

            var z = src.duplicate();
            z.name = "Minimap Zoom";
            z.moveBefore(cover);
            z.inPoint = t0;
            z.outPoint = tEnd;
            if (z.hasAudio) z.audioEnabled = false;

            var mp = z.property("ADBE Mask Parade");
            for (var m = mp.numProperties; m >= 1; m--) mp.property(m).remove();
            var ep = z.property("ADBE Effect Parade");
            for (var e = ep.numProperties; e >= 1; e--) ep.property(e).remove();

            addSlider(z, "Zoom", 0);
            addSlider(z, "Enlarge %", opts.enlarge);
            var tp = ep.addProperty("ADBE Point Control");
            tp.name = "Position Offset";
            tp.property(1).setValue([0, 0]);
            var cb = ep.addProperty("ADBE Checkbox Control");
            cb.name = "Outline";
            cb.property(1).setValue(opts.outline ? 1 : 0);
            addSlider(z, "Outline Width", opts.outlineWidth);
            addSlider(z, "Background Dim %", opts.dim);
            var lc = ep.addProperty("ADBE Layer Control");
            lc.name = "Source Layer";
            lc.property(1).setValue(src.index);

            var st = ep.addProperty("ADBE Stroke");
            try { st.property(2).setValue(1); } catch (s1) {}
            try { st.property(4).setValue([1, 1, 1]); } catch (s2) {}
            try {
                var hp = st.property(6);
                hp.setValue(hp.hasMax ? hp.maxValue : 0.95);
            } catch (s3) {}
            try {
                st.property(5).expression =
                    'var s = transform.scale[0] / 100;\n' +
                    'Math.max(0.1, effect("Outline Width")("Slider") / Math.max(s, 0.01));';
            } catch (s4) {}
            try {
                st.property(7).expression =
                    'value * (effect("Outline")("Checkbox") == 1 ? effect("Zoom")("Slider") / 100 : 0);';
            } catch (s5) {}

            var sh = ep.addProperty("ADBE Drop Shadow");
            try { sh.property(4).setValue(0); } catch (e1) {}
            try { sh.property(5).setValue(40); } catch (e2) {}
            try { sh.property(2).expression = 'value * effect("Zoom")("Slider") / 100;'; } catch (e3) {}

            var shape = new Shape();
            shape.vertices = scalePts(MK.V, sx, sy);
            shape.inTangents = scalePts(MK.I, sx, sy);
            shape.outTangents = scalePts(MK.O, sx, sy);
            shape.closed = true;
            var mask = mp.addProperty("ADBE Mask Atom");
            mask.name = "Minimap";
            mask.property("ADBE Mask Shape").setValue(shape);
            mask.property("ADBE Mask Feather").setValue([MK.feather, MK.feather]);
            mask.property("ADBE Mask Offset").setValue(MK.expansion * sx);

            var tr = z.property("ADBE Transform Group");
            var ap = tr.property("ADBE Anchor Point");
            while (ap.numKeys > 0) ap.removeKey(1);
            ap.expression = "";
            ap.setValue([anchorX, anchorY]);

            tr.property("ADBE Position").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'L.toComp(anchorPoint) + effect("Position Offset")("Point") * z;';

            tr.property("ADBE Scale").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'var base = L.transform.scale;\n' +
                'var k = linear(z, 0, 1, 1, effect("Enlarge %")("Slider") / 100);\n' +
                '[base[0] * k, base[1] * k];';

            tr.property("ADBE Rotate Z").expression = 'effect("Source Layer")("Layer").transform.rotation;';
            tr.property("ADBE Opacity").expression = 'effect("Source Layer")("Layer").transform.opacity;';

            var links = [dim, cover];
            for (var li = 0; li < links.length; li++) {
                var lk = links[li].property("ADBE Effect Parade").addProperty("ADBE Layer Control");
                lk.name = "Zoom Layer";
                lk.property(1).setValue(z.index);
            }

            dim.property("ADBE Transform Group").property("ADBE Opacity").expression =
                'try {\n' +
                '  var Z = effect("Zoom Layer")("Layer");\n' +
                '  Z.effect("Zoom")("Slider") / 100 * Z.effect("Background Dim %")("Slider");\n' +
                '} catch (e) { 0; }';

            var cmp = cover.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
            cmp.name = "Minimap";
            cmp.property("ADBE Mask Shape").setValue(shape);
            cmp.property("ADBE Mask Feather").setValue([1, 1]);
            cmp.property("ADBE Mask Offset").setValue((MK.expansion + 2) * sx);
            var ctr = cover.property("ADBE Transform Group");
            ctr.property("ADBE Anchor Point").expression = 'effect("Zoom Layer")("Layer").effect("Source Layer")("Layer").transform.anchorPoint;';
            ctr.property("ADBE Position").expression =
                'var L = effect("Zoom Layer")("Layer").effect("Source Layer")("Layer");\n' +
                'L.toComp(L.transform.anchorPoint);';
            ctr.property("ADBE Scale").expression = 'effect("Zoom Layer")("Layer").effect("Source Layer")("Layer").transform.scale;';
            ctr.property("ADBE Rotate Z").expression = 'effect("Zoom Layer")("Layer").effect("Source Layer")("Layer").transform.rotation;';
            ctr.property("ADBE Opacity").expression =
                'try { 90 * effect("Zoom Layer")("Layer").effect("Zoom")("Slider") / 100; } catch (e) { 0; }';

            var zs = z.property("ADBE Effect Parade").property("Zoom").property(1);
            zs.setValueAtTime(t0, 0);
            zs.setValueAtTime(tIn, 100);
            if (opts.holdSec > 0) zs.setValueAtTime(tHoldEnd, 100);
            zs.setValueAtTime(tEnd, 0);
            var ease = [new KeyframeEase(0, 80)];
            for (var k = 1; k <= zs.numKeys; k++) {
                zs.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER);
                zs.setTemporalEaseAtKey(k, ease, ease);
            }

            deselectAll(comp);
            z.selected = true;
        } catch (err) {
            errMsg = "Minimap Zoom failed: " + err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "Created Minimap Zoom.");
    }

    // =========================================================================
    //  5. ABILITY HIGHLIGHT (exact Deadlock_Ability_Highlight.jsx logic)
    // =========================================================================
    var ABILITY_TRANSITION_FRAMES = 20;
    var ABILITY_REF_W = 1920;
    var ABILITY_REF_H = 1080;
    var ABILITY_RIG_TAG = "DeadlockAbilityHighlight:";

    var ABILITY_PATHS = [
        {"vertices":[[825.5,987.75],[790.5,1022.75],[808.658508300781,1053.43908691406],[816.9208984375,1056.69091796875],[816.973022460938,1066.75012207031],[825.5625,1067.25],[833.889099121094,1066.78515625],[834.10888671875,1056.68334960938],[845.631591796875,1051.38427734375],[860.5,1022.75]],"inTangents":[[19.3299560546875,0],[0,-19.3299560546875],[-10.8236083984375,-5.952392578125],[-2.91693115234375,-0.735107421875],[-0.22821044921875,-1.50146484375],[-1.57257080078125,0],[-0.03253173828125,0.381591796875],[-0.10888671875,0.129150390625],[-3.43682861328125,2.4207763671875],[0,11.8360595703125]],"outTangents":[[-19.3299560546875,0],[0,13.2249755859375],[2.5740966796875,1.4156494140625],[0.0166015625,-0.06591796875],[0.0894775390625,0.5623779296875],[1.6851806640625,0],[0.17340087890625,-2.03515625],[3.90081787109375,-1.8697509765625],[8.9931640625,-6.3343505859375],[0,-19.3299560546875]]},
        {"vertices":[[914.75,971.25],[879.75,1006.25],[897.908508300781,1036.93908691406],[905.1083984375,1040.31604003906],[905.223022460938,1050.75024414062],[914.8125,1051.25],[924.014099121094,1050.7578125],[924.23388671875,1040.15600585938],[934.881591796875,1034.88427734375],[949.75,1006.25]],"inTangents":[[19.3299560546875,0],[0,-19.3299560546875],[-10.8236083984375,-5.952392578125],[-2.91693115234375,-0.735107421875],[-0.22821044921875,-1.50146484375],[-1.57257080078125,0],[-0.03253173828125,0.381591796875],[-0.10888671875,0.129150390625],[-3.43682861328125,2.4207763671875],[0,11.8360595703125]],"outTangents":[[-19.3299560546875,0],[0,13.2249755859375],[2.5740966796875,1.4156494140625],[0.0166015625,-0.06591796875],[0.0894775390625,0.5623779296875],[1.6851806640625,0],[0.17340087890625,-2.03515625],[3.90081787109375,-1.8697509765625],[8.9931640625,-6.3343505859375],[0,-19.3299560546875]]},
        {"vertices":[[1004.75,971.13427734375],[969.748291015625,1006.13427734375],[987.906799316406,1036.82336425781],[995.106689453125,1040.20031738281],[995.221313476562,1050.63452148438],[1004.81243896484,1051.13427734375],[1014.01434326172,1050.64208984375],[1014.23413085938,1040.04028320312],[1024.8818359375,1034.7685546875],[1039.75024414062,1006.13427734375]],"inTangents":[[19.3302001953125,0],[0,-19.3299560546875],[-10.8236083984375,-5.952392578125],[-2.91693115234375,-0.735107421875],[-0.22821044921875,-1.50146484375],[-1.57415771484375,0],[-0.03253173828125,0.381591796875],[-0.10888671875,0.129150390625],[-3.43682861328125,2.4207763671875],[0,11.8360595703125]],"outTangents":[[-19.3316650390625,0],[0,13.2249755859375],[2.5740966796875,1.4156494140625],[0.0166015625,-0.06591796875],[0.0894775390625,0.5623779296875],[1.68548583984375,0],[0.17340087890625,-2.03515625],[3.90081787109375,-1.8697509765625],[8.9931640625,-6.3343505859375],[0,-19.3299560546875]]},
        {"vertices":[[1095,987.338684082031],[1059.99829101562,1022.33868408203],[1078.15673828125,1053.02795410156],[1085.35668945312,1056.40490722656],[1085.40881347656,1067.21411132812],[1095,1067.7138671875],[1104.95190429688,1067.193359375],[1105.23413085938,1056.21655273438],[1115.1318359375,1050.97314453125],[1130.00024414062,1022.33868408203]],"inTangents":[[19.3302001953125,0],[0,-19.3299560546875],[-10.82373046875,-5.952392578125],[-2.9169921875,-0.735107421875],[-0.2281494140625,-1.50146484375],[-1.57421875,0],[-0.0325927734375,0.381591796875],[-0.10888671875,0.129150390625],[-3.436767578125,2.4207763671875],[0,11.8362426757812]],"outTangents":[[-19.331787109375,0],[0,13.2251586914062],[2.5740966796875,1.4156494140625],[0.0166015625,-0.06591796875],[0.0894775390625,0.5623779296875],[1.6854248046875,0],[0.17333984375,-2.03515625],[3.90087890625,-1.8697509765625],[8.9931640625,-6.3343505859375],[0,-19.3299560546875]]}
    ];

    function scaleUniform(points, scale) {
        var scaled = [];
        for (var i = 0; i < points.length; i++) {
            scaled.push([points[i][0] * scale, points[i][1] * scale]);
        }
        return scaled;
    }

    function circleHudPath(labeledPath) {
        var top = labeledPath.vertices[0];
        var left = labeledPath.vertices[1];
        var right = labeledPath.vertices[labeledPath.vertices.length - 1];
        var x = (left[0] + right[0]) / 2;
        var y = (left[1] + right[1]) / 2;
        var rx = (right[0] - left[0]) / 2;
        var ry = y - top[1];
        var tx = rx * 0.5522847498;
        var ty = ry * 0.5522847498;
        return {
            vertices: [[x, y - ry], [x - rx, y], [x, y + ry], [x + rx, y]],
            inTangents: [[tx, 0], [0, -ty], [-tx, 0], [0, ty]],
            outTangents: [[-tx, 0], [0, ty], [tx, 0], [0, -ty]]
        };
    }

    function maskCenter(vertices) {
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (var i = 0; i < vertices.length; i++) {
            var point = vertices[i];
            minX = Math.min(minX, point[0]);
            minY = Math.min(minY, point[1]);
            maxX = Math.max(maxX, point[0]);
            maxY = Math.max(maxY, point[1]);
        }
        return [(minX + maxX) / 2, (minY + maxY) / 2];
    }

    function drawHudPath(layer, path, filled) {
        transformProp(layer, "ADBE Anchor Point").setValue([0, 0]);
        transformProp(layer, "ADBE Position").setValue([0, 0]);
        var contents = layer.property("ADBE Root Vectors Group");
        var group = contents.addProperty("ADBE Vector Group");
        var paths = group.property("ADBE Vectors Group");
        paths.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(path);
        if (filled) {
            paths.addProperty("ADBE Vector Graphic - Fill")
                .property("ADBE Vector Fill Opacity").setValue(100);
        } else {
            var stroke = paths.addProperty("ADBE Vector Graphic - Stroke");
            stroke.property("ADBE Vector Stroke Color").setValue([1, 1, 1, 1]);
            stroke.property("ADBE Vector Stroke Width").setValue(3);
            stroke.property("ADBE Vector Stroke Line Join").setValue(2);
            var trim = paths.addProperty("ADBE Vector Filter - Trim");
            return trim.property("ADBE Vector Trim End");
        }
    }

    function applyProgressEase(progress) {
        if (progress.expressionEnabled) progress.expressionEnabled = false;
        var shortInfluence = new KeyframeEase(0, 12);
        var longInfluence = new KeyframeEase(0, 87);
        var bezier = KeyframeInterpolationType.BEZIER;
        for (var i = 1; i <= progress.numKeys; i++) {
            progress.setInterpolationTypeAtKey(i, bezier, bezier);
            progress.setTemporalAutoBezierAtKey(i, false);
            progress.setTemporalContinuousAtKey(i, false);
            var incoming = i === 2 ? longInfluence : shortInfluence;
            var outgoing = i === progress.numKeys - 1 ? longInfluence : shortInfluence;
            progress.setTemporalEaseAtKey(i, [incoming], [outgoing]);
        }
    }

    function createAbilityHighlight(ability, omitLabel) {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select exactly one gameplay layer in the active composition.");
        }
        var source = comp.selectedLayers[0];
        var time = comp.time;
        if (!(source instanceof AVLayer) || !source.source || !source.hasVideo ||
                source.adjustmentLayer || source.nullLayer) {
            return resultJson(false, "Select the gameplay video or gameplay precomp.");
        }
        if (source.threeDLayer || source.parent) {
            return resultJson(false, "Use an unparented 2D gameplay layer.");
        }
        var hudScale = comp.width / ABILITY_REF_W;
        if (Math.abs(comp.height - ABILITY_REF_H * hudScale) > 0.01 ||
                Math.abs(comp.pixelAspect - 1) > 0.0001) {
            return resultJson(false, "The built-in HUD masks need a square-pixel 16:9 composition.");
        }
        if (typeof source.setTrackMatte !== "function") {
            return resultJson(false, "This script requires After Effects 23.0 or newer.");
        }

        var frame = comp.frameDuration;
        var gameplayEnd = Math.min(comp.duration, source.outPoint);
        var availableFrames = Math.floor((gameplayEnd - time) / frame + 0.000001);
        var minimumFrames = 2 * ABILITY_TRANSITION_FRAMES + 1;
        if (time < source.inPoint || availableFrames < minimumFrames) {
            return resultJson(false, "Park the playhead over gameplay with at least " + minimumFrames + " frames left.");
        }

        var highlightFrames = Math.min(availableFrames, Math.max(minimumFrames, Math.round(2 / frame)));
        var end = Math.min(gameplayEnd, time + highlightFrames * frame);
        var lastFrame = time + (highlightFrames - 1) * frame;
        var transitionDuration = ABILITY_TRANSITION_FRAMES * frame;
        var data = ABILITY_PATHS[ability - 1];
        if (omitLabel) data = circleHudPath(data);

        var path = new Shape();
        path.vertices = scaleUniform(data.vertices, hudScale);
        path.inTangents = scaleUniform(data.inTangents, hudScale);
        path.outTangents = scaleUniform(data.outTangents, hudScale);
        path.closed = true;

        var center = maskCenter(path.vertices);
        var prefix = "Ability " + ability + " Highlight" + (omitLabel ? " (Without Label)" : "");
        var serial = 1;
        while (comp.layer("MASTER | " + prefix + " " + serial)) serial++;
        var name = prefix + " " + serial;
        var cutout, matte, nested, icon, outline, master;
        var step = "Duplicate gameplay";

        app.beginUndoGroup("Create Deadlock Ability Highlight");
        try {
            cutout = source.duplicate();
            cutout.locked = false;
            cutout.name = "Live Gameplay";
            cutout.enabled = true;
            cutout.audioEnabled = false;
            cutout.solo = false;
            cutout.guideLayer = false;
            cutout.inPoint = time;
            cutout.outPoint = end;
            cutout.blendingMode = BlendingMode.NORMAL;
            cutout.moveToBeginning();

            step = "Set up alpha matte";
            matte = comp.layers.addShape();
            matte.name = "HUD Alpha Matte";
            drawHudPath(matte, path, true);
            matte.inPoint = time;
            matte.outPoint = end;
            matte.moveBefore(cutout);
            cutout.setTrackMatte(matte, TrackMatteType.ALPHA);
            matte.enabled = false;

            step = "Precompose the cutout";
            nested = comp.layers.precompose([matte.index, cutout.index], name + " Cutout", true);
            for (var i = 1; i <= comp.numLayers; i++) {
                var candidate = comp.layer(i);
                if (candidate instanceof AVLayer && candidate.source === nested) {
                    icon = candidate;
                    break;
                }
            }
            if (!icon) throw new Error("Could not locate the generated cutout.");
            nested.duration = comp.duration;
            icon.startTime = 0;
            var liveGameplay = nested.layer("Live Gameplay");
            var alphaMatte = nested.layer("HUD Alpha Matte");
            liveGameplay.startTime = source.startTime;
            alphaMatte.startTime = 0;
            liveGameplay.inPoint = alphaMatte.inPoint = time;
            liveGameplay.outPoint = alphaMatte.outPoint = end;
            liveGameplay.setTrackMatte(alphaMatte, TrackMatteType.ALPHA);
            alphaMatte.enabled = false;
            icon.name = name;
            icon.inPoint = time;
            icon.outPoint = end;
            icon.moveToBeginning();

            step = "Set cutout pivot";
            transformProp(icon, "ADBE Anchor Point").setValue(center);
            transformProp(icon, "ADBE Position").setValue(center);

            step = "Draw white shape outline";
            outline = comp.layers.addShape();
            outline.name = name + " White Outline";
            outline.inPoint = time;
            outline.outPoint = end;
            var outlineTrimEnd = drawHudPath(outline, path, false);
            outline.moveBefore(icon);
            outline.parent = icon;

            step = "Create MASTER controls";
            master = comp.layers.addNull();
            master.name = "MASTER | " + name;
            master.inPoint = time;
            master.outPoint = end;
            master.moveBefore(outline);
            transformProp(master, "ADBE Position").setValue([comp.width / 2, 850 * hudScale]);
            var slider = master.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
            slider.name = "Highlight Progress";
            var progress = slider.property(1);
            progress.setValueAtTime(time, 0);
            progress.setValueAtTime(time + transitionDuration, 100);
            if (highlightFrames > minimumFrames) {
                progress.setValueAtTime(lastFrame - transitionDuration, 100);
            }
            progress.setValueAtTime(lastFrame, 0);
            applyProgressEase(progress);

            var expression = 'var master = thisComp.layer("' + master.name + '");\n' +
                'var progress = clamp(master.effect("Highlight Progress")(1), 0, 100);\n';
            transformProp(icon, "ADBE Position").expression = expression +
                'linear(progress, 0, 100, value, master.transform.position);';
            transformProp(icon, "ADBE Scale").expression = expression +
                'var size = linear(progress, 0, 100, 100, 175); [size, size];';
            transformProp(icon, "ADBE Opacity").expression = expression +
                'linear(progress, 0, 10, 0, 100);';
            outlineTrimEnd.expression = expression + 'progress;';

            deselectAll(comp);
            master.comment = ABILITY_RIG_TAG + [source.id, icon.id, outline.id].join(",");
            master.selected = true;
            app.endUndoGroup();
            return resultJson(true, "Created Ability " + ability + ". Move MASTER to set the target.");
        } catch (error) {
            if (master && isValid(master)) master.remove();
            if (outline && isValid(outline)) outline.remove();
            if (icon && isValid(icon)) icon.remove();
            if (nested && isValid(nested)) nested.remove();
            if (matte && isValid(matte)) matte.remove();
            if (cutout && isValid(cutout)) cutout.remove();
            app.endUndoGroup();
            return resultJson(false, step + ": " + (error.message || String(error)));
        }
    }

    function layerById(comp, id) {
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer.id === id) return layer;
        }
        return null;
    }

    function setAbilityOutAtPlayhead() {
        var comp = app.project.activeItem;
        if (!(comp instanceof CompItem) || comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select the MASTER for the highlight you want to retime.");
        }
        var master = comp.selectedLayers[0];
        var comment = master.comment;
        if (comment.indexOf(ABILITY_RIG_TAG) !== 0) {
            return resultJson(false, "Select a MASTER generated by this version of the script.");
        }
        var ids = comment.substring(ABILITY_RIG_TAG.length).split(",");
        var source = layerById(comp, Number(ids[0]));
        var icon = layerById(comp, Number(ids[1]));
        var outline = layerById(comp, Number(ids[2]));
        var effects = master.property("ADBE Effect Parade");
        var slider = effects && effects.property("Highlight Progress");
        var progress = slider && slider.property(1);
        if (!source || !icon || !outline || !progress || (progress.numKeys !== 3 && progress.numKeys !== 4)) {
            return resultJson(false, "The highlight needs its source, cutout, outline and generated Progress keys.");
        }
        var live = icon.source.layer("Live Gameplay");
        var matte = icon.source.layer("HUD Alpha Matte");
        if (!live || !matte || master.locked || icon.locked || outline.locked || live.locked || matte.locked) {
            return resultJson(false, "The highlight layers and nested matte must exist and be unlocked.");
        }

        var frame = comp.frameDuration;
        var inEnd = progress.keyTime(2);
        var holdFrames = Math.round((comp.time - inEnd) / frame) - ABILITY_TRANSITION_FRAMES;
        if (holdFrames < 0) {
            return resultJson(false, "Park the playhead at least 20 frames after the IN animation ends.");
        }
        var outEnd = comp.time;
        var outStart = outEnd - ABILITY_TRANSITION_FRAMES * frame;
        var limit = Math.min(comp.duration, source.outPoint);
        if (outEnd - limit > frame * 0.000001) {
            return resultJson(false, "Park the playhead at or before the end of the selected gameplay.");
        }
        var end = Math.min(outEnd + frame, limit);

        var errMsg = null;
        app.beginUndoGroup("Set Highlight Out at Playhead");
        try {
            var layers = [master, icon, outline, live, matte];
            for (var i = 0; i < layers.length; i++) layers[i].outPoint = end;
            while (progress.numKeys > 2) progress.removeKey(progress.numKeys);
            if (holdFrames > 0) progress.setValueAtTime(outStart, 100);
            progress.setValueAtTime(outEnd, 0);
            applyProgressEase(progress);
        } catch (err) {
            errMsg = err.message || String(err);
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "OUT ends at the playhead.");
    }

    // =========================================================================
    //  6. TIME ZOOM (comp "test 1", base 1920x1080 — Timer HUD + Bounce + Glow)
    // =========================================================================
    var HUD1080_W = 1920;
    var HUD1080_H = 1080;

    var TIME_V = [
        [1004.4445, 8.4938],
        [917.3333, 8.4938],
        [917.3333, 37.5748],
        [1004.4445, 37.5748]
    ];
    var TIME_Z = [[0, 0], [0, 0], [0, 0], [0, 0]];
    var TIME_ANCHOR_X = 960.8889;
    var TIME_ANCHOR_Y = 23.0343;

    // =========================================================================
    //  7. LIFE ZOOM (comp "test 2", base 1920x1080 — Health Bar HUD + Glow)
    // =========================================================================
    var LIFE_V = [
        [493.0544, 658.7007],
        [416.4742, 688.1119],
        [505.8177, 933.3905],
        [529.6797, 929.2286],
        [511.367, 787.4442],
        [587.6698, 764.6921],
        [570.7444, 710.0316],
        [535.9724, 721.745],
        [503.598, 731.6738]
    ];
    var LIFE_Z = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];
    var LIFE_ANCHOR_X = 502.072;
    var LIFE_ANCHOR_Y = 796.0456;

    function applyHudZoom(opts, cfg) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        if (comp.selectedLayers.length !== 1) {
            return resultJson(false, "Select the gameplay layer (exactly one).");
        }
        var src = comp.selectedLayers[0];
        if (!(src instanceof AVLayer) || src.threeDLayer) {
            return resultJson(false, "Select a 2D footage or precomp layer with the gameplay.");
        }

        var fd = comp.frameDuration;
        var t0 = opts.trimToAnim ? comp.time : src.inPoint;
        var layerEnd = Math.min(comp.duration, src.outPoint);
        var inDur = opts.inFrames * fd;
        var outFrames = (opts.outFrames !== undefined && opts.outFrames !== null) ? opts.outFrames : opts.inFrames;
        var hasOut = outFrames > 0;
        var outDur = outFrames * fd;

        var tIn = t0 + inDur;
        var tHoldEnd, tEnd, tOutKeyEnd;

        if (hasOut && opts.outAtEnd) {
            // Place reversed exit animation right at the end of the layer/comp
            tEnd = layerEnd;
            tOutKeyEnd = Math.max(tIn + fd, layerEnd - fd);
            tHoldEnd = Math.max(tIn, tOutKeyEnd - outDur);
        } else if (hasOut) {
            tHoldEnd = tIn + opts.holdSec;
            tOutKeyEnd = tHoldEnd + outDur;
            tEnd = Math.min(layerEnd, tOutKeyEnd + fd);
        } else {
            tHoldEnd = tIn;
            tOutKeyEnd = layerEnd;
            tEnd = layerEnd;
        }

        if (tEnd <= t0 + fd) {
            return resultJson(false, "Park the playhead earlier so there is room for the animation.");
        }

        var sx = (src.width > 0) ? (src.width / HUD1080_W) : 1;
        var sy = (src.height > 0) ? (src.height / HUD1080_H) : 1;
        var anchorX = cfg.anchorX * sx;
        var anchorY = cfg.anchorY * sy;
        var compScaleY = comp.height / HUD1080_H;
        var yOffset = (opts.yOffset || 0) * compScaleY;

        var errMsg = null;
        var glowSkipped = false;
        app.beginUndoGroup("SC Toolkit - " + cfg.layerName);
        try {
            var dim = null;
            if (opts.dim > 0) {
                dim = comp.layers.addSolid([0, 0, 0], cfg.layerName + " Dim", comp.width, comp.height, comp.pixelAspect);
                dim.moveBefore(src);
                dim.inPoint = t0;
                dim.outPoint = opts.trimToAnim ? tEnd : src.outPoint;
            }

            var z = src.duplicate();
            z.name = cfg.layerName;
            if (dim) {
                z.moveBefore(dim);
            } else if (z.index !== src.index - 1) {
                z.moveBefore(src);
            }
            z.enabled = true;
            if (opts.trimToAnim) {
                z.inPoint = t0;
                z.outPoint = tEnd;
            }
            if (opts.muteAudio && z.hasAudio) z.audioEnabled = false;

            var ep = z.property("ADBE Effect Parade");
            for (var e = ep.numProperties; e >= 1; e--) ep.property(e).remove();
            var mp = z.property("ADBE Mask Parade");
            for (var m = mp.numProperties; m >= 1; m--) mp.property(m).remove();

            // Controls
            addSlider(z, "Zoom", 0);
            addSlider(z, "Enlarge %", opts.enlarge);
            var tp = ep.addProperty("ADBE Point Control");
            tp.name = "Position Offset";
            tp.property(1).setValue([0, yOffset]);

            if (cfg.hasBounce) {
                var cbBounce = ep.addProperty("ADBE Checkbox Control");
                cbBounce.name = "Bounce";
                cbBounce.property(1).setValue(opts.bounce ? 1 : 0);
            }

            var cbOut = ep.addProperty("ADBE Checkbox Control");
            cbOut.name = "Outline";
            cbOut.property(1).setValue(opts.outline ? 1 : 0);
            addSlider(z, "Outline Width", opts.outlineWidth);

            if (opts.glow) {
                addSlider(z, "Glow Exposure", opts.glowExposure);
            }

            addSlider(z, "Background Dim %", opts.dim);
            var lc = ep.addProperty("ADBE Layer Control");
            lc.name = "Source Layer";
            lc.property(1).setValue(src.index);

            // Stroke BEFORE mask (AE 2026 safe order)
            var st = ep.addProperty("ADBE Stroke");
            if (st) {
                try { st.property(2).setValue(1); } catch (s1) {}
                try { st.property(3).setValue(0); } catch (s2) {}
                try { st.property(4).setValue(parseHexRGB(opts.color)); } catch (s3) {}
                try {
                    var hp = st.property(6);
                    var hv = opts.hardness;
                    if (hp.hasMin && hv < hp.minValue) hv = hp.minValue;
                    if (hp.hasMax && hv > hp.maxValue) hv = hp.maxValue;
                    hp.setValue(hv);
                } catch (s4) {}
                if (typeof cfg.strokeSpacing === "number") {
                    try { st.property(10).setValue(cfg.strokeSpacing); } catch (sSp) {}
                }
                try {
                    st.property(5).expression =
                        'var z = clamp(effect("Zoom")("Slider") / 100, 0, 1);\n' +
                        'effect("Outline")("Checkbox") == 1 ? effect("Outline Width")("Slider") * z : 0;';
                } catch (s5) {}
                try {
                    st.property(7).expression =
                        'var z = clamp(effect("Zoom")("Slider") / 100, 0, 1);\n' +
                        '(effect("Outline")("Checkbox") == 1 && z > 0.01) ? value : 0;';
                } catch (s6) {}
            }

            // Optional Deep Glow 2 (PEDG2) matching test 1 & test 2
            if (opts.glow) {
                if (ep.canAddProperty("PEDG2")) {
                    var dg = ep.addProperty("PEDG2");
                    if (dg) {
                        var gc = parseHexRGB(opts.glowColor);
                        try { dg.property("PEDG2-0017").setValue(opts.glowRadius); } catch (g1) {}
                        try { dg.property("PEDG2-0020").setValue(0); } catch (g2) {}
                        try { dg.property("PEDG2-0043").setValue(1); } catch (g3) {}
                        try { dg.property("PEDG2-0042").setValue([gc[0], gc[1], gc[2], 1]); } catch (g4) {}
                        try {
                            dg.property("PEDG2-0018").expression =
                                'var z = clamp(effect("Zoom")("Slider") / 100, 0, 1);\n' +
                                'effect("Glow Exposure")("Slider") * z;';
                        } catch (g5) {}
                    }
                } else {
                    glowSkipped = true;
                }
            }

            // Mask (name BEFORE setValue(shape))
            var shape = new Shape();
            shape.vertices = scalePts(cfg.vertices, sx, sy);
            shape.inTangents = scalePts(cfg.zeros, sx, sy);
            shape.outTangents = scalePts(cfg.zeros, sx, sy);
            shape.closed = true;

            var mask = mp.addProperty("ADBE Mask Atom");
            mask.name = cfg.maskName;
            mask.property("ADBE Mask Shape").setValue(shape);

            // Transform
            var tr = z.property("ADBE Transform Group");
            var ap = tr.property("ADBE Anchor Point");
            while (ap.numKeys > 0) ap.removeKey(1);
            ap.expression = "";
            ap.setValue([anchorX, anchorY]);

            tr.property("ADBE Position").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'L.toComp(anchorPoint) + effect("Position Offset")("Point") * z;';

            // Unclamped scale formula so Bounce overshoot works naturally
            tr.property("ADBE Scale").expression =
                'var z = effect("Zoom")("Slider") / 100;\n' +
                'var L = effect("Source Layer")("Layer");\n' +
                'var base = L.transform.scale;\n' +
                'var k = 1 + z * (effect("Enlarge %")("Slider") / 100 - 1);\n' +
                '[base[0] * k, base[1] * k];';

            tr.property("ADBE Rotate Z").expression = 'effect("Source Layer")("Layer").transform.rotation;';
            tr.property("ADBE Opacity").expression = 'effect("Source Layer")("Layer").transform.opacity;';

            if (dim) {
                var lk = dim.property("ADBE Effect Parade").addProperty("ADBE Layer Control");
                lk.name = "Zoom Layer";
                lk.property(1).setValue(z.index);
                dim.property("ADBE Transform Group").property("ADBE Opacity").expression =
                    'try {\n' +
                    '  var Z = effect("Zoom Layer")("Layer");\n' +
                    '  clamp(Z.effect("Zoom")("Slider") / 100, 0, 1) * Z.effect("Background Dim %")("Slider");\n' +
                    '} catch (e) { 0; }';
            }

            // Re-fetch Zoom slider after adding all effects
            var zs = z.property("ADBE Effect Parade").property("Zoom").property(1);
            zs.setValueAtTime(t0, 0);
            zs.setValueAtTime(tIn, 100);
            if (hasOut) {
                if (tHoldEnd > tIn + fd * 0.5) {
                    zs.setValueAtTime(tHoldEnd, 100);
                }
                zs.setValueAtTime(tOutKeyEnd, 0);
            }

            if (cfg.hasBounce && opts.bounce) {
                // Linear keys + damped overshoot on entry arrival (key 2), clean reversed exit at the end
                for (var kb = 1; kb <= zs.numKeys; kb++) {
                    zs.setInterpolationTypeAtKey(kb, KeyframeInterpolationType.LINEAR);
                }
                zs.expression =
                    'if (effect("Bounce")("Checkbox") != 1 || numKeys < 2) { value; } else {\n' +
                    '  var amp = 0.039, freq = 2, decay = 9;\n' +
                    '  var n = nearestKey(time).index;\n' +
                    '  if (key(n).time > time) n--;\n' +
                    '  if (n === 2) {\n' +
                    '    var t = time - key(n).time;\n' +
                    '    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n' +
                    '    value + v * amp * (Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t));\n' +
                    '  } else { value; }\n' +
                    '}';
            } else {
                // Mirrored ease: entry (outInf -> inInf) and reversed exit (inInf -> outInf)
                var easeOut = [new KeyframeEase(0, cfg.easeOutInf || 38)];
                var easeIn = [new KeyframeEase(0, cfg.easeInInf || 98)];
                for (var k = 1; k <= zs.numKeys; k++) {
                    zs.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER);
                }
                if (zs.numKeys === 2) {
                    zs.setTemporalEaseAtKey(1, easeOut, easeOut);
                    zs.setTemporalEaseAtKey(2, easeIn, easeOut);
                } else if (zs.numKeys === 4) {
                    zs.setTemporalEaseAtKey(1, easeOut, easeOut);
                    zs.setTemporalEaseAtKey(2, easeIn, easeOut);
                    zs.setTemporalEaseAtKey(3, easeOut, easeIn);
                    zs.setTemporalEaseAtKey(4, easeOut, easeOut);
                } else {
                    var easeMid = [new KeyframeEase(0, 80)];
                    for (var k3 = 1; k3 <= zs.numKeys; k3++) {
                        zs.setTemporalEaseAtKey(k3, easeMid, easeMid);
                    }
                }
            }

            deselectAll(comp);
            z.selected = true;
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        var msg = "Created " + cfg.layerName + (glowSkipped ? " (Deep Glow 2 not found, skipped)." : ".");
        return resultJson(true, msg);
    }

    function applyTimeZoom(opts) {
        return applyHudZoom(opts, {
            layerName: "Time Zoom",
            maskName: "Time",
            vertices: TIME_V,
            zeros: TIME_Z,
            anchorX: TIME_ANCHOR_X,
            anchorY: TIME_ANCHOR_Y,
            hasBounce: true,
            strokeSpacing: 0,
            easeOutInf: 33.33,
            easeInInf: 90
        });
    }

    function applyLifeZoom(opts) {
        return applyHudZoom(opts, {
            layerName: "Life Zoom",
            maskName: "Life",
            vertices: LIFE_V,
            zeros: LIFE_Z,
            anchorX: LIFE_ANCHOR_X,
            anchorY: LIFE_ANCHOR_Y,
            hasBounce: false,
            strokeSpacing: 15,
            easeOutInf: 38,
            easeInInf: 98
        });
    }

    // =========================================================================
    //  8. SHAPES (Create Circle, Batch Trim Paths, Batch Dashes/Dots, Batch FX)
    // =========================================================================
    var SHAPE_BOUNCE_EXPR =
        'if (numKeys < 2) { value; } else {\n' +
        '  var amp = 0.039, freq = 2, decay = 9;\n' +
        '  var n = nearestKey(time).index;\n' +
        '  if (key(n).time > time) n--;\n' +
        '  if (n > 0) {\n' +
        '    var t = time - key(n).time;\n' +
        '    var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);\n' +
        '    value + v * amp * (Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t));\n' +
        '  } else { value; }\n' +
        '}';

    function collectStrokesRecursive(group, list, depth) {
        if (!group || depth > 7) return;
        for (var i = 1; i <= group.numProperties; i++) {
            var p = group.property(i);
            var mn = p.matchName;
            if (mn === "ADBE Vector Group") {
                collectStrokesRecursive(p.property("ADBE Vectors Group"), list, depth + 1);
            } else if (mn === "ADBE Vector Graphic - Stroke") {
                list.push(p);
            }
        }
    }

    function clearDashes(dashesGroup) {
        if (!dashesGroup) return;
        for (var i = dashesGroup.numProperties; i >= 1; i--) {
            try { dashesGroup.property(i).remove(); } catch (e) {}
        }
    }

    function applyDashToStroke(strokeProp, mode, dashVal, gapVal, spinSpeed) {
        var dashes = strokeProp.property("ADBE Vector Stroke Dashes");
        if (!dashes) return;

        if (mode === "solid") {
            clearDashes(dashes);
            try { strokeProp.property("ADBE Vector Stroke Line Cap").setValue(1); } catch (e1) {}
            return;
        }

        if (mode === "dashed") {
            clearDashes(dashes);
            try { strokeProp.property("ADBE Vector Stroke Line Cap").setValue(1); } catch (e2) {}
            var d1 = dashes.addProperty("ADBE Vector Stroke Dash 1");
            if (d1) d1.setValue(Math.max(0.5, dashVal));
            if (gapVal > 0 && Math.abs(gapVal - dashVal) > 0.01) {
                var g1 = dashes.addProperty("ADBE Vector Stroke Gap 1");
                if (g1) g1.setValue(gapVal);
            }
            if (spinSpeed && spinSpeed !== 0) {
                var offD = dashes.addProperty("ADBE Vector Stroke Offset");
                if (offD) offD.expression = "time * " + spinSpeed + ";";
            }
            return;
        }

        if (mode === "dots") {
            clearDashes(dashes);
            try { strokeProp.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (e3) {} // Round Cap
            var d0 = dashes.addProperty("ADBE Vector Stroke Dash 1");
            if (d0) d0.setValue(0);
            var g0 = dashes.addProperty("ADBE Vector Stroke Gap 1");
            if (g0) g0.setValue(Math.max(1, gapVal));
            if (spinSpeed && spinSpeed !== 0) {
                var offP = dashes.addProperty("ADBE Vector Stroke Offset");
                if (offP) offP.expression = "time * " + spinSpeed + ";";
            }
            return;
        }

        if (mode === "spin") {
            // In AE, Dash 1 and Offset exist as hidden properties until addProperty() activates them
            if (dashes.canAddProperty("ADBE Vector Stroke Dash 1")) {
                var dNew = dashes.addProperty("ADBE Vector Stroke Dash 1");
                if (dNew) dNew.setValue(Math.max(1, dashVal));
            }
            if (dashes.canAddProperty("ADBE Vector Stroke Offset")) {
                dashes.addProperty("ADBE Vector Stroke Offset");
            }
            var offProp = dashes.property("ADBE Vector Stroke Offset");
            if (offProp && offProp.canSetExpression) {
                if (!spinSpeed || spinSpeed === 0) {
                    offProp.expression = "";
                } else {
                    offProp.expression = "time * " + spinSpeed + ";";
                }
            }
        }
    }

    function addDeepGlowToLayer(layer, expVal, radVal) {
        var ep = layer.property("ADBE Effect Parade");
        if (!ep || !ep.canAddProperty("PEDG2")) return false;
        var dg = ep.addProperty("PEDG2");
        if (!dg) return false;
        try { dg.property("PEDG2-0017").setValue(radVal); } catch (g1) {}
        try { dg.property("PEDG2-0018").setValue(expVal); } catch (g2) {}
        try { dg.property("PEDG2-0020").setValue(0); } catch (g3) {}
        try { dg.property("PEDG2-0043").setValue(1); } catch (g4) {} // None / inherit shape color
        try { dg.property("PEDG2-0082").setValue(100); } catch (g5) {}
        return true;
    }

    function applyBouncePopIn(layer, t0, frames, fd) {
        var sc = layer.property("ADBE Transform Group").property("ADBE Scale");
        if (!sc) return;
        var target = sc.value;
        var targetArr = (target && target.length >= 2) ? [target[0], target[1]] : [100, 100];
        if (targetArr[0] < 1 && targetArr[1] < 1) targetArr = [100, 100];

        while (sc.numKeys > 0) sc.removeKey(1);
        sc.expression = "";
        sc.setValueAtTime(t0, [0, 0]);
        sc.setValueAtTime(t0 + frames * fd, targetArr);
        sc.setInterpolationTypeAtKey(1, KeyframeInterpolationType.LINEAR);
        sc.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR);
        sc.expression = SHAPE_BOUNCE_EXPR;
    }

    function createCircleShape(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }

        var fd = comp.frameDuration;
        var t0 = comp.time;
        var rgb = parseHexRGB(opts.color || "#FFFFFF");
        var fillRgb = parseHexRGB(opts.fillColor || opts.color || "#FFFFFF");
        var size = Math.max(4, Number(opts.size) || 105);
        var width = Math.max(0.5, Number(opts.strokeWidth) || 3);
        var style = opts.style || "solid";
        var glowSkipped = false;
        var errMsg = null;

        app.beginUndoGroup("SC Toolkit - Create Circle");
        try {
            var layer = comp.layers.addShape();
            var labelName = style === "dots" ? "Dotted Circle" : (style === "dashed" ? "Dashed Circle" : "Circle Ring");
            layer.name = labelName;
            layer.inPoint = t0;
            layer.outPoint = comp.duration;

            var contents = layer.property("ADBE Root Vectors Group");
            var grp = contents.addProperty("ADBE Vector Group");
            grp.name = "Circle";
            var vecs = grp.property("ADBE Vectors Group");

            var ell = vecs.addProperty("ADBE Vector Shape - Ellipse");
            ell.property("ADBE Vector Ellipse Size").setValue([size, size]);

            var st = vecs.addProperty("ADBE Vector Graphic - Stroke");
            st.property("ADBE Vector Stroke Color").setValue([rgb[0], rgb[1], rgb[2], 1]);
            st.property("ADBE Vector Stroke Width").setValue(width);
            if (style === "dashed" || style === "dots") {
                applyDashToStroke(st, style, Number(opts.dash) || 10, Number(opts.gap) || 12, opts.spin ? (Number(opts.spinSpeed) || 60) : 0);
            }

            if (opts.fillOn) {
                var fl = vecs.addProperty("ADBE Vector Graphic - Fill");
                fl.property("ADBE Vector Fill Color").setValue([fillRgb[0], fillRgb[1], fillRgb[2], 1]);
                fl.property("ADBE Vector Fill Opacity").setValue(opts.fillOpacity !== undefined ? Number(opts.fillOpacity) : 12);
            }

            if (opts.bounce) {
                applyBouncePopIn(layer, t0, 8, fd);
            }

            if (opts.glow) {
                if (!addDeepGlowToLayer(layer, 0.036, 142)) {
                    glowSkipped = true;
                }
            }

            deselectAll(comp);
            layer.selected = true;
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        var createdLabel = style === "dots" ? "Dotted Circle" : (style === "dashed" ? "Dashed Circle" : "Circle Ring");
        return resultJson(true, "Created " + createdLabel + (glowSkipped ? " (Deep Glow 2 not found)." : "."));
    }

    function getSelectedShapeLayers(comp) {
        var out = [];
        var sel = comp.selectedLayers;
        if (!sel) return out;
        for (var i = 0; i < sel.length; i++) {
            if (sel[i].matchName === "ADBE Vector Layer") out.push(sel[i]);
        }
        return out;
    }

    function batchTrimPaths(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        var shapes = getSelectedShapeLayers(comp);
        if (shapes.length === 0) {
            return resultJson(false, "Select one or more Shape Layers.");
        }

        var fd = comp.frameDuration;
        var durFrames = Math.max(2, Number(opts.durationFrames) || 25);
        var staggerFrames = Math.max(0, Number(opts.staggerFrames) || 0);
        var dur = durFrames * fd;
        var mode = opts.mode || "in";

        var easeStart = [new KeyframeEase(0, 12)];
        var easeEnd = [new KeyframeEase(0, 68)];
        var errMsg = null;

        app.beginUndoGroup("SC Toolkit - Batch Trim Paths");
        try {
            for (var i = 0; i < shapes.length; i++) {
                var layer = shapes[i];
                var tStart = comp.time + i * staggerFrames * fd;
                var contents = layer.property("ADBE Root Vectors Group");

                // Reuse or add root Trim Paths so it affects all shapes in the layer
                var trim = null;
                for (var p = 1; p <= contents.numProperties; p++) {
                    if (contents.property(p).matchName === "ADBE Vector Filter - Trim") {
                        trim = contents.property(p);
                        break;
                    }
                }
                if (!trim) {
                    trim = contents.addProperty("ADBE Vector Filter - Trim");
                }

                var sp = trim.property("ADBE Vector Trim Start");
                var ep = trim.property("ADBE Vector Trim End");
                var op = trim.property("ADBE Vector Trim Offset");
                while (sp.numKeys > 0) sp.removeKey(1);
                while (ep.numKeys > 0) ep.removeKey(1);
                while (op.numKeys > 0) op.removeKey(1);
                sp.expression = "";
                ep.expression = "";
                op.expression = "";

                if (mode === "in") {
                    sp.setValue(0);
                    ep.setValueAtTime(tStart, 0);
                    ep.setValueAtTime(tStart + dur, 100);
                    ep.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER);
                    ep.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER);
                    ep.setTemporalEaseAtKey(1, easeStart, easeStart);
                    ep.setTemporalEaseAtKey(2, easeEnd, easeStart);
                } else if (mode === "inout") {
                    sp.setValue(0);
                    var layerEnd = Math.min(comp.duration, layer.outPoint);
                    var tOutEnd = Math.max(tStart + dur + fd, layerEnd - fd);
                    var tOutStart = Math.max(tStart + dur, tOutEnd - dur);

                    ep.setValueAtTime(tStart, 0);
                    ep.setValueAtTime(tStart + dur, 100);
                    if (tOutStart > tStart + dur + fd * 0.5) {
                        ep.setValueAtTime(tOutStart, 100);
                    }
                    ep.setValueAtTime(tOutEnd, 0);

                    for (var k = 1; k <= ep.numKeys; k++) {
                        ep.setInterpolationTypeAtKey(k, KeyframeInterpolationType.BEZIER);
                    }
                    if (ep.numKeys === 4) {
                        ep.setTemporalEaseAtKey(1, easeStart, easeStart);
                        ep.setTemporalEaseAtKey(2, easeEnd, easeStart);
                        ep.setTemporalEaseAtKey(3, easeStart, easeEnd);
                        ep.setTemporalEaseAtKey(4, easeStart, easeStart);
                    } else {
                        for (var k3 = 1; k3 <= ep.numKeys; k3++) ep.setTemporalEaseAtKey(k3, easeEnd, easeEnd);
                    }
                } else if (mode === "pass") {
                    var delay = Math.max(fd, Math.round(durFrames * 0.45) * fd);
                    ep.setValueAtTime(tStart, 0);
                    ep.setValueAtTime(tStart + dur, 100);
                    ep.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER);
                    ep.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER);
                    ep.setTemporalEaseAtKey(1, easeStart, easeStart);
                    ep.setTemporalEaseAtKey(2, easeEnd, easeStart);

                    sp.setValueAtTime(tStart + delay, 0);
                    sp.setValueAtTime(tStart + delay + dur, 100);
                    sp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.BEZIER);
                    sp.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER);
                    sp.setTemporalEaseAtKey(1, easeStart, easeStart);
                    sp.setTemporalEaseAtKey(2, easeEnd, easeStart);
                }
            }
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, "Applied Trim Paths (" + mode + ") to " + shapes.length + " shape layer(s).");
    }

    function batchStrokeStyle(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        var shapes = getSelectedShapeLayers(comp);
        if (shapes.length === 0) {
            return resultJson(false, "Select one or more Shape Layers.");
        }

        var mode = opts.mode || "dashed";
        var dashVal = Number(opts.dash);
        if (isNaN(dashVal)) dashVal = 10;
        var gapVal = Number(opts.gap);
        if (isNaN(gapVal)) gapVal = 12;
        var spinSpeed = Number(opts.spinSpeed);
        if (isNaN(spinSpeed)) spinSpeed = 60;

        var strokeCount = 0;
        var errMsg = null;
        app.beginUndoGroup("SC Toolkit - Batch Stroke Style");
        try {
            for (var i = 0; i < shapes.length; i++) {
                var strokes = [];
                collectStrokesRecursive(shapes[i].property("ADBE Root Vectors Group"), strokes, 0);
                for (var s = 0; s < strokes.length; s++) {
                    applyDashToStroke(strokes[s], mode, dashVal, gapVal, mode === "spin" ? spinSpeed : 0);
                    strokeCount++;
                }
            }
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        if (strokeCount === 0) return resultJson(false, "No Stroke found inside selected Shape Layers.");
        return resultJson(true, "Updated " + strokeCount + " stroke(s) across " + shapes.length + " layer(s).");
    }

    function batchShapeFX(opts) {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            return resultJson(false, "Open a comp first.");
        }
        var sel = comp.selectedLayers;
        if (!sel || sel.length === 0) {
            return resultJson(false, "Select one or more layers.");
        }

        var fxType = opts.fx;
        var fd = comp.frameDuration;
        var t0 = comp.time;
        var errMsg = null;
        var actionLabel = "";

        app.beginUndoGroup("SC Toolkit - Batch FX");
        try {
            if (fxType === "deepGlow") {
                // Smart toggle: if all selected have enabled PEDG2, disable; otherwise add/enable
                var allEnabled = true;
                for (var i = 0; i < sel.length; i++) {
                    var epCheck = sel[i].property("ADBE Effect Parade");
                    var existing = epCheck ? epCheck.property("PEDG2") : null;
                    if (!existing || !existing.enabled) {
                        allEnabled = false;
                        break;
                    }
                }
                var added = 0, toggled = 0, missing = false;
                for (var j = 0; j < sel.length; j++) {
                    var ep = sel[j].property("ADBE Effect Parade");
                    if (!ep) continue;
                    var dg = ep.property("PEDG2");
                    if (allEnabled) {
                        if (dg) { dg.enabled = false; toggled++; }
                    } else if (dg) {
                        dg.enabled = true;
                        toggled++;
                    } else {
                        if (addDeepGlowToLayer(sel[j], 0.036, 142)) {
                            added++;
                        } else {
                            missing = true;
                        }
                    }
                }
                if (missing && added === 0 && toggled === 0) {
                    app.endUndoGroup();
                    return resultJson(false, "Deep Glow 2 (PEDG2) is not installed.");
                }
                actionLabel = allEnabled
                    ? ("Disabled Deep Glow 2 on " + toggled + " layer(s).")
                    : ("Enabled Deep Glow 2 on " + (added + toggled) + " layer(s).");
            } else if (fxType === "roughen") {
                var allRough = true;
                for (var r0 = 0; r0 < sel.length; r0++) {
                    var epR0 = sel[r0].property("ADBE Effect Parade");
                    var exR = epR0 ? epR0.property("ADBE Roughen Edges") : null;
                    if (!exR || !exR.enabled) { allRough = false; break; }
                }
                var rCount = 0;
                for (var r1 = 0; r1 < sel.length; r1++) {
                    var epR = sel[r1].property("ADBE Effect Parade");
                    if (!epR) continue;
                    var rf = epR.property("ADBE Roughen Edges");
                    if (allRough) {
                        if (rf) { rf.enabled = false; rCount++; }
                    } else if (rf) {
                        rf.enabled = true;
                        rCount++;
                    } else if (epR.canAddProperty("ADBE Roughen Edges")) {
                        rf = epR.addProperty("ADBE Roughen Edges");
                        try { rf.property("ADBE Roughen Edges-0002").setValue(9.2); } catch (re1) {}
                        try { rf.property("ADBE Roughen Edges-0003").setValue(1); } catch (re2) {}
                        try { rf.property("ADBE Roughen Edges-0005").setValue(17); } catch (re3) {}
                        try { rf.property("ADBE Roughen Edges-0008").setValue(2); } catch (re4) {}
                        rCount++;
                    }
                }
                actionLabel = allRough
                    ? ("Disabled Roughen Edges on " + rCount + " layer(s).")
                    : ("Enabled Roughen Edges on " + rCount + " layer(s).");
            } else if (fxType === "bounce") {
                var stagger = Math.max(0, Number(opts.staggerFrames) || 0);
                for (var b = 0; b < sel.length; b++) {
                    applyBouncePopIn(sel[b], t0 + b * stagger * fd, 8, fd);
                }
                actionLabel = "Applied 8f Bounce Pop-in to " + sel.length + " layer(s).";
            }
        } catch (err) {
            errMsg = err.toString();
        }
        app.endUndoGroup();

        if (errMsg) return resultJson(false, errMsg);
        return resultJson(true, actionLabel);
    }

    return {
        applyHeroes: applyHeroes,
        applyScore: applyScore,
        applyItemZoom: applyItemZoom,
        applyTimeZoom: applyTimeZoom,
        applyLifeZoom: applyLifeZoom,
        createCircleShape: createCircleShape,
        batchTrimPaths: batchTrimPaths,
        batchStrokeStyle: batchStrokeStyle,
        batchShapeFX: batchShapeFX,
        zoomMap: zoomMap,
        getMapMaskStatus: getMapMaskStatus,
        saveMapMask: saveMapMask,
        resetMapMask: resetMapMask,
        createAbilityHighlight: createAbilityHighlight,
        setAbilityOutAtPlayhead: setAbilityOutAtPlayhead
    };
})();
