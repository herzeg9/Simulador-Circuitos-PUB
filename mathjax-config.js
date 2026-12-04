/* MathJax 3.2.2. Carregado antes de startup.js.
   ui/safe bloqueia javascript: em \href. \class fica restrito às classes do destaque. */
window.MathJax = {
    loader: {
        load: ['input/asciimath', 'input/tex', 'output/chtml', '[tex]/html', 'ui/safe']
    },
    tex: {
        packages: { '[+]': ['html'] }
    },
    asciimath: {
        delimiters: [['`', '`']]
    },
    options: {
        safeOptions: {
            allow: {
                URLs: 'safe',
                classes: 'safe',
                cssIDs: 'safe',
                styles: 'safe'
            },
            safeProtocols: {
                http: true,
                https: true,
                file: false,
                javascript: false,
                data: false
            },
            classPattern: /^(?:mjx|s-inc)[-a-zA-Z0-9_.]*$/
        }
    }
};
