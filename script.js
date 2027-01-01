const API_URL = "https://www.wolframcloud.com/obj/herzeghenrique/simulador-circuitos-api-v2"; 

let idCounter = 1; // contador interno apenas para uid único (cuid-N), não para nomes

/**
 * Prefixo IEEE do nome automático por tipo de componente.
 * @param {string} tipo
 * @returns {string}
 */
function prefixoNomePorTipo(tipo) {
    const map = {
        Resistor: 'R',
        VoltageSource: 'V',
        CurrentSource: 'I',
        Capacitor: 'C',
        Inductor: 'L',
        VCVS: 'E',
        VCCS: 'G',
        CCVS: 'H',
        CCCS: 'F',
        Transformer: 'T'
    };
    return map[tipo] || 'X';
}

/**
 * Próximo índice disponível para um tipo (R1, R2… independente de V1, C1…).
 * Reutiliza buracos: se só existir R3, o próximo resistor será R1.
 *
 * @param {string} tipo
 * @returns {number}
 */
function proximoIndiceTipo(tipo) {
    const prefix = prefixoNomePorTipo(tipo);
    const re = new RegExp('^' + prefix + '(\\d+)$', 'i');
    const usados = new Set();
    document.querySelectorAll('.nome-comp').forEach(inp => {
        const m = String(inp.value || '').trim().match(re);
        if (m) usados.add(parseInt(m[1], 10));
    });
    let i = 1;
    while (usados.has(i)) i++;
    return i;
}

/**
 * Cada exemplo tem dois campos:
 *  - regime: { modo: 'DC'|'AC', frequencia?: string }
 *    Modo natural do exemplo. Aplicado automaticamente ao carregar para
 *    desambiguar a leitura — antes os nomes diziam "Capacitor em DC"
 *    mas o simulador não trocava o toggle ao carregar.
 *  - circuito: lista de componentes no mesmo schema do gerarJSON()
 *    (com campo opcional "Fase" para fontes AC já pré-configuradas).
 *
 * O campo "Fase" só é consumido pelo carregarExemplo() quando o
 * regime do exemplo é AC e o componente é uma fonte independente.
 */
const exemplos = {
    "divisor": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "100", "Nos": [1, 2]},
            {"Componente": "R2", "Tipo": "Resistor", "Valor": "100", "Nos": [2, 0]}
        ]
    },
    "ponte": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "12", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 2]},
            {"Componente": "R2", "Tipo": "Resistor", "Valor": "1k", "Nos": [2, 0]},
            {"Componente": "R3", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 3]},
            {"Componente": "R4", "Tipo": "Resistor", "Valor": "1k", "Nos": [3, 0]},
            {"Componente": "R_Ponte", "Tipo": "Resistor", "Valor": "500", "Nos": [2, 3]}
        ]
    },
    "amp": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V_In", "Tipo": "VoltageSource", "Valor": "5", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 0]},
            {"Componente": "E_Amp", "Tipo": "VCVS", "Valor": "3", "Nos": [2, 0, 1, 0]},
            {"Componente": "R_Carga", "Tipo": "Resistor", "Valor": "10k", "Nos": [2, 0]}
        ]
    },
    "misto": {
        regime: { modo: 'AC', frequencia: '60' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "20", "Fase": "60", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "2", "Nos": [1, 2]},
            {"Componente": "R2", "Tipo": "Resistor", "Valor": "2", "Nos": [2, 0]},
            {"Componente": "R3", "Tipo": "Resistor", "Valor": "2", "Nos": [2, 3]},
            {"Componente": "V2", "Tipo": "VoltageSource", "Valor": "10", "Fase": "-30", "Nos": [3, 0]}
        ]
    },
    "capacitor_dc": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 2]},
            {"Componente": "C1", "Tipo": "Capacitor", "Valor": "100u", "Nos": [2, 0]}
        ]
    },
    "indutor_dc": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "100", "Nos": [1, 2]},
            {"Componente": "L1", "Tipo": "Inductor", "Valor": "100m", "Nos": [2, 0]}
        ]
    },
    "vccs_amp": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V_In", "Tipo": "VoltageSource", "Valor": "5", "Nos": [1, 0]},
            {"Componente": "R_In", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 0]},
            {"Componente": "G_Amp", "Tipo": "VCCS", "Valor": "0.01", "Nos": [2, 0, 1, 0]},
            {"Componente": "R_Carga", "Tipo": "Resistor", "Valor": "100", "Nos": [2, 0]}
        ]
    },
    "ccvs_teste": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "5", "Nos": [1, 2]},
            {"Componente": "H1", "Tipo": "CCVS", "Valor": "2", "Nos": [2, 0], "Alvo": "R1"}
        ]
    },
    "cccs_bjt": {
        regime: { modo: 'DC' },
        circuito: [
            {"Componente": "I_Base", "Tipo": "CurrentSource", "Valor": "1m", "Nos": [0, 1]},
            {"Componente": "R_Base", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 0]},
            {"Componente": "F_BJT", "Tipo": "CCCS", "Valor": "100", "Nos": [2, 0], "Alvo": "R_Base"},
            {"Componente": "R_Col", "Tipo": "Resistor", "Valor": "10", "Nos": [2, 0]}
        ]
    },
    "trafo_step_up": {
        regime: { modo: 'AC', frequencia: '60' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Nos": [1, 0]},
            {"Componente": "T1", "Tipo": "Transformer", "Valor": "1:2", "Nos": [1, 0, 2, 0]},
            {"Componente": "R_Carga", "Tipo": "Resistor", "Valor": "100", "Nos": [2, 0]}
        ]
    },
    "rc_s": {
        regime: { modo: 'S' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Laplace": {"Tipo": "degrau", "Amplitude": "10"}, "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "1k", "Nos": [1, 2]},
            {"Componente": "C1", "Tipo": "Capacitor", "Valor": "100u", "CondicaoInicial": "0", "Nos": [2, 0]}
        ]
    },
    "rl_s": {
        regime: { modo: 'S' },
        circuito: [
            {"Componente": "V1", "Tipo": "VoltageSource", "Valor": "10", "Laplace": {"Tipo": "degrau", "Amplitude": "10"}, "Nos": [1, 0]},
            {"Componente": "R1", "Tipo": "Resistor", "Valor": "100", "Nos": [1, 2]},
            {"Componente": "L1", "Tipo": "Inductor", "Valor": "100m", "CondicaoInicial": "0", "Nos": [2, 0]}
        ]
    }
};

/**
 * Carrega um exemplo de circuito, limpando a lista atual e preenchendo com os componentes do exemplo selecionado.
 * @param {string} chave - Chave do exemplo a ser carregado (ex.: 'divisor', 'ponte', 'vccs_amp', 'ccvs_teste', 'cccs_bjt', ...).
 * @returns {void}
 */
function carregarExemplo(chave) {
    const ch = (chave == null ? '' : String(chave)).trim();
    if (!ch) return;

    // FASE 6 — exemplos personalizados salvos pelo usuário (localStorage)
    if (ch.startsWith('custom:')) {
        const idx = parseInt(ch.slice('custom:'.length), 10);
        const lib = _lerBibliotecaCustom();
        if (!Number.isFinite(idx) || idx < 0 || idx >= lib.length) return;
        const entry = lib[idx];
        if (!entry || !entry.state) return;
        restaurarEstadoSalvo(entry.state);
        _atualizarBotaoApagarExemplo();
        return;
    }

    const entry = exemplos[ch];
    if (!entry) return;
    const lista = document.getElementById('listaComponentes');
    if (!lista) return;

    // Suporta tanto o schema novo {regime, circuito} quanto o antigo (array
    // direto) — defensivo caso algum exemplo legado tenha sobrevivido.
    const circuito = Array.isArray(entry) ? entry : entry.circuito;
    const regime = Array.isArray(entry) ? null : entry.regime;

    // FASE 7 — aplica o regime natural do exemplo ANTES de adicionar os
    // componentes, para que as fontes nasçam com os inputs de AC já visíveis
    // (e a fase configurada via campo "Fase" seja aceita pelo .val-input-fase).
    if (regime) {
        const modo = regime.modo === 'AC' ? 'AC' : regime.modo === 'S' ? 'S' : 'DC';
        definirModoSimulacao(modo);
        if (regime.frequencia != null) {
            const freqEl = document.getElementById('inputFrequenciaAc');
            if (freqEl) freqEl.value = String(regime.frequencia);
        }
    }

    lista.innerHTML = '';
    idCounter = 1;

    circuito.forEach(comp => {
        add(comp.Tipo, comp.Componente, comp.Nos, comp.Valor, comp.Alvo);

        // Fase de fontes AC já pré-configurada no exemplo.
        if (comp.Fase != null && (comp.Tipo === 'VoltageSource' || comp.Tipo === 'CurrentSource')) {
            const li = lista.lastElementChild;
            if (li) {
                const faseEl = li.querySelector('.val-input-fase');
                if (faseEl) faseEl.value = String(comp.Fase);
            }
        }
        const liCriado = lista.lastElementChild;
        if (liCriado && comp.CondicaoInicial != null) {
            const icEl = liCriado.querySelector('.val-input-ic');
            if (icEl) icEl.value = String(comp.CondicaoInicial);
        }
        if (liCriado && comp.Laplace && (comp.Tipo === 'VoltageSource' || comp.Tipo === 'CurrentSource')) {
            const sel = liCriado.querySelector('.val-input-laplace');
            const amp = liCriado.querySelector('.val-input-amp');
            const alpha = liCriado.querySelector('.val-input-alpha');
            if (sel && comp.Laplace.Tipo) sel.value = String(comp.Laplace.Tipo);
            if (amp) {
                const ampVal = comp.Laplace.Amplitude != null ? comp.Laplace.Amplitude : comp.Valor;
                if (ampVal != null) amp.value = String(ampVal);
            }
            if (alpha && comp.Laplace.Alpha != null) alpha.value = String(comp.Laplace.Alpha);
            ligarCamposDominioS(liCriado);
        }
    });

    _atualizarBotaoApagarExemplo();
    if (regime) _mostrarToastRegime(regime);
}

/**
 * FASE 7 — Toast efêmero informando o regime aplicado ao carregar um exemplo.
 * Some sozinho em ~2.5s. Idempotente: substitui qualquer toast anterior.
 *
 * @param {{modo:string, frequencia?:string}} regime
 */
function _mostrarToastRegime(regime) {
    if (!regime) return;
    const msg = regime.modo === 'AC'
        ? `Carregado em modo AC, ${regime.frequencia || '60'} Hz`
        : regime.modo === 'S'
            ? 'Carregado em modo s (Laplace)'
            : 'Carregado em modo DC';

    let toast = document.getElementById('regimeToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'regimeToast';
        toast.className = 'regime-toast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.remove('regime-toast--ac', 'regime-toast--dc', 'regime-toast--s');
    toast.classList.add(regime.modo === 'AC' ? 'regime-toast--ac' : regime.modo === 'S' ? 'regime-toast--s' : 'regime-toast--dc');

    // Restart animation: força reflow para reiniciar o fade-out
    toast.classList.remove('is-visible');
    void toast.offsetWidth;
    toast.classList.add('is-visible');

    if (toast._timerId) clearTimeout(toast._timerId);
    toast._timerId = setTimeout(() => {
        toast.classList.remove('is-visible');
    }, 2500);
}

/**
 * Mostra o toast com o modo DC/AC atualmente selecionado.
 * O texto é definido no carregamento do exemplo; sem isto, o toggle
 * deixa o status preso no regime em que o preset foi carregado.
 */
function _mostrarToastModoAtual() {
    const modo = getModoSimulacao();
    const freqEl = document.getElementById('inputFrequenciaAc');
    _mostrarToastRegime({
        modo,
        frequencia: freqEl ? freqEl.value : undefined
    });
}

/**
 * Remove todos os componentes da lista e reseta o contador de IDs.
 * @returns {void}
 */
function limparTudo() {
    const lista = document.getElementById('listaComponentes');
    lista.innerHTML = "";
    idCounter = 1;
    const resAntigo = document.getElementById('resultado');
    if (resAntigo) resAntigo.innerHTML = "";
    const selEx = document.getElementById('exemplosSelect');
    if (selEx) selEx.value = "";
    try { localStorage.removeItem(_STORAGE_KEY_CIRCUITO); } catch (e) { /* ignore */ }
}

/**
 * FASE 6 — Renumera os nós do circuito para 1,2,3,... (sem buracos),
 * preservando o nó 0 (GND) e a topologia. Útil após muitos add/remove
 * que deixam números esparsos como [0, 4, 7, 12].
 *
 * Mapeamento determinístico: ordena os nós não-GND por valor crescente
 * e atribui 1,2,3 nessa ordem. Atualiza inputs no DOM, metadados de
 * inserção em série, e re-dispara a renderização do esquemático.
 *
 * @returns {void}
 */
function renumerarNos() {
    const lista = document.getElementById('listaComponentes');
    if (!lista) return;
    const itens = Array.from(lista.querySelectorAll('.comp-item'));
    if (!itens.length) {
        alert('Adicione componentes antes de renumerar os nós.');
        return;
    }

    // Coleta todos os números de nó atualmente usados (todos os inputs .no-*)
    const usados = new Set();
    itens.forEach(it => {
        it.querySelectorAll('input.no-a, input.no-b, input.no-c, input.no-d').forEach(inp => {
            const n = parseInt((inp.value || '').trim(), 10);
            if (Number.isFinite(n) && n !== 0) usados.add(n);
        });
    });

    if (!usados.size) {
        alert('Não há nós para renumerar (todos os componentes estão no GND).');
        return;
    }

    const ordenados = [...usados].sort((a, b) => a - b);
    const map = new Map();
    ordenados.forEach((antigo, i) => map.set(antigo, i + 1));

    // Verifica se já está sequencial — evita poluir o estado e o autosave
    const jaSequencial = ordenados.every((n, i) => n === i + 1);
    if (jaSequencial) {
        alert('Os nós já estão numerados sequencialmente (1, 2, 3, ...). Nada a fazer.');
        return;
    }

    const remap = (v) => {
        const n = parseInt((v || '').trim(), 10);
        if (!Number.isFinite(n)) return v;
        if (n === 0) return '0';
        return String(map.get(n) ?? n);
    };

    itens.forEach(it => {
        it.querySelectorAll('input.no-a, input.no-b, input.no-c, input.no-d').forEach(inp => {
            inp.value = remap(inp.value);
        });
        // Atualiza também os metadados de inserção em série (data-series-old-value e data-series-new-node)
        const ds = it.dataset;
        if (ds.seriesOldValue) ds.seriesOldValue = remap(ds.seriesOldValue);
        if (ds.seriesNewNode) ds.seriesNewNode = remap(ds.seriesNewNode);
    });

    // Re-dispara a sincronização (esquemático ao vivo + autosave + validação)
    if (typeof agendarRerenderEsquematico === 'function') agendarRerenderEsquematico();
    if (typeof validarTopologia === 'function') validarTopologia();
    if (typeof salvarEstadoLocal === 'function') salvarEstadoLocal();
}

/**
 * Valida se um valor numérico (após processar sufixos) é negativo.
 * Componentes que não podem ter valores negativos: Resistor, Capacitor
 * @param {string} tipo - Tipo do componente
 * @param {string} valorStr - String do valor (pode conter sufixos como 'k', 'm', etc)
 * @returns {boolean} - true se o valor é inválido (negativo), false caso contrário
 */
function validarValorNegativo(tipo, valorStr) {
    // Apenas Resistor e Capacitor não podem ter valores negativos
    if (tipo !== 'Resistor' && tipo !== 'Capacitor') {
        return false; // Não precisa validar para outros tipos
    }
    
    if (!valorStr || valorStr.trim() === '') {
        return false; // Valor vazio não é considerado negativo
    }
    
    // Remove espaços e verifica se começa com sinal negativo
    const valorLimpo = valorStr.trim();
    if (valorLimpo.startsWith('-')) {
        return true; // Valor negativo detectado
    }
    
    // Tenta extrair o número antes dos sufixos para verificar se é negativo
    const match = valorLimpo.match(/^-?\d+\.?\d*/);
    if (match) {
        const num = parseFloat(match[0]);
        if (num < 0) {
            return true; // Valor numérico negativo
        }
    }
    
    return false; // Valor válido
}

/**
 * Valida se o valor de um componente é igual a zero (ou <= 0 onde proibido),
 * evitando divisão por zero na API (R = 0 em passosS, C = 0 ou L = 0 em AC/S, Razao = 0).
 * @param {string} tipo
 * @param {string} valorStr
 * @param {string} [modo='DC']
 * @returns {string|null} Mensagem de erro em português, ou null se válido.
 */
function validarValorZeroComponente(tipo, valorStr, modo = 'DC') {
    if (!valorStr || String(valorStr).trim() === '') return null;
    const raw = String(valorStr).trim();
    if (tipo === 'Transformer') {
        if (normalizarRazaoTrafo(raw) == null) {
            return 'A razão do transformador deve ser maior que zero (ex.: 1:2, 1/2, 0.5 ou 2).';
        }
        return null;
    }
    const expandido = (typeof aplicarSufixosValor === 'function') ? aplicarSufixosValor(raw) : raw;
    const num = Number(expandido);
    if (!Number.isFinite(num)) return null;
    if (tipo === 'Resistor' && num === 0) {
        return 'O resistor não pode ter resistência igual a zero (R = 0). Para curto-circuito, conecte os terminais ao mesmo nó.';
    }
    if (tipo === 'Capacitor' && (modo === 'AC' || modo === 'S') && num <= 0) {
        return 'O capacitor deve ter capacitância maior que zero (C > 0).';
    }
    if (tipo === 'Inductor' && (modo === 'AC' || modo === 'S') && num <= 0) {
        return 'O indutor deve ter indutância maior que zero (L > 0).';
    }
    return null;
}

/**
 * Processa o valor do input e valida se é negativo para componentes que não permitem valores negativos.
 * @param {HTMLElement} input - Elemento input do valor
 * @param {string} tipo - Tipo do componente
 * @returns {void}
 */
function validarInputValor(input, tipo) {
    const valor = input.value.trim();
    const isNegativo = validarValorNegativo(tipo, valor);
    const wrapper = input.parentElement;
    
    // Remove classe de erro e tooltip existente
    input.classList.remove('error');
    let tooltip = wrapper.querySelector('.tooltip-error');
    if (tooltip) {
        tooltip.remove();
    }
    
    // Se for negativo, adiciona classe de erro e tooltip
    if (isNegativo) {
        input.classList.add('error');
        tooltip = document.createElement('span');
        tooltip.className = 'tooltip-error';
        tooltip.textContent = 'Valor não pode ser negativo!';
        wrapper.appendChild(tooltip);
        
        // Adiciona eventos para mostrar tooltip ao hover e foco (apenas uma vez)
        if (!wrapper.dataset.tooltipListeners) {
            const mostrarTooltip = () => {
                const tooltipAtual = wrapper.querySelector('.tooltip-error');
                if (tooltipAtual && input.classList.contains('error')) {
                    tooltipAtual.style.visibility = 'visible';
                    tooltipAtual.style.opacity = '1';
                }
            };
            const esconderTooltip = () => {
                if (!input.matches(':focus')) {
                    const tooltipAtual = wrapper.querySelector('.tooltip-error');
                    if (tooltipAtual) {
                        tooltipAtual.style.visibility = 'hidden';
                        tooltipAtual.style.opacity = '0';
                    }
                }
            };
            
            wrapper.addEventListener('mouseenter', mostrarTooltip);
            wrapper.addEventListener('mouseleave', esconderTooltip);
            input.addEventListener('focus', mostrarTooltip);
            input.addEventListener('blur', esconderTooltip);
            wrapper.dataset.tooltipListeners = 'true';
        }
    }
}

/** @returns {'DC'|'AC'|'S'} */
function getModoSimulacao() {
    const body = (typeof document !== 'undefined') ? document.body : null;
    const m = body && body.dataset ? body.dataset.modoSim : undefined;
    if (m === 'AC' || m === 'S' || m === 'DC') return m;
    const el = (typeof document !== 'undefined' && document.getElementById)
        ? document.getElementById('toggleModoAc')
        : null;
    return el && el.checked ? 'AC' : 'DC';
}

function definirModoSimulacao(modo) {
    const m = modo === 'AC' || modo === 'S' ? modo : 'DC';
    if (document.body && document.body.dataset) document.body.dataset.modoSim = m;
    const toggle = document.getElementById('toggleModoAc');
    if (toggle) toggle.checked = m === 'AC';
    sincronizarModoSimulacao();
}

function escapeAttr(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function defaultValPorTipo(tipo, val) {
    if (val != null && val !== '') return String(val);
    if (tipo === 'VCVS' || tipo === 'VCCS' || tipo === 'CCVS' || tipo === 'CCCS') return '2';
    if (tipo === 'Capacitor') return '100u';
    if (tipo === 'Inductor') return '1m';
    if (tipo === 'Transformer') return '1:2';
    return '1k';
}

/**
 * FASE 5.2: normaliza a razão de um trafo digitada pelo usuário.
 * Aceita "a:b" (1:2), "a/b" (1/2), decimal ("0.5") ou inteiro ("2").
 * Devolve a string já no formato que o backend entende via parseValue/ToExpression.
 * Returns null se a razão for inválida ou não positiva.
 *
 * @param {string} raw
 * @returns {string|null}
 */
function normalizarRazaoTrafo(raw) {
    if (raw == null) return null;
    let s = String(raw).trim();
    if (!s) return null;
    if (s.includes(':')) {
        const partes = s.split(':').map(p => p.trim());
        if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
        s = `${partes[0]}/${partes[1]}`;
    }
    const partes = s.split('/');
    let num;
    if (partes.length === 2) {
        const a = parseFloat(partes[0]);
        const b = parseFloat(partes[1]);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
        num = a / b;
    } else {
        num = parseFloat(s);
    }
    if (!Number.isFinite(num) || num <= 0) return null;
    return s;
}

/**
 * HTML dos controles de valor para VoltageSource / CurrentSource (blocos DC e AC no mesmo card).
 */
function buildFonteIndepValorHtml(tipo, val) {
    const v = defaultValPorTipo(tipo, val);
    return `
    <span class="src-val-dc">
        <span class="label-val">Val</span>
        <span class="val-input-wrapper"><input type="text" class="val-input val-input-dc" value="${escapeAttr(v)}" data-tipo="${escapeAttr(tipo)}"></span>
    </span>
    <span class="src-val-ac">
        <span class="label-val">Módulo</span>
        <span class="val-input-wrapper"><input type="text" class="val-input val-input-mod" value="${escapeAttr(v)}" data-tipo="${escapeAttr(tipo)}"></span>
        <span class="label-val">Fase (°)</span>
        <span class="val-input-wrapper"><input type="text" class="val-input val-input-fase" value="0" data-tipo="${escapeAttr(tipo)}"></span>
    </span>
    <span class="src-val-s" data-laplace="degrau">
        <span class="label-val">Forma</span>
        <select class="val-input-laplace" aria-label="Transformada de Laplace da fonte">
            <option value="degrau">Degrau</option>
            <option value="impulso">Impulso</option>
            <option value="exponencial">Exponencial</option>
        </select>
        <span class="label-val">Amplitude</span>
        <span class="val-input-wrapper"><input type="text" class="val-input val-input-amp" value="${escapeAttr(v)}" data-tipo="${escapeAttr(tipo)}" placeholder="número ou nome (ex.: v10)" autocomplete="off"></span>
        <span class="src-alpha">
            <span class="label-val">α</span>
            <span class="val-input-wrapper"><input type="text" class="val-input val-input-alpha" value="1" data-tipo="${escapeAttr(tipo)}" placeholder="número ou nome (ex.: v10)" autocomplete="off"></span>
        </span>
    </span>`;
}

function htmlCondicaoInicial(rotulo) {
    return `
    <span class="src-ic">
        <span class="label-val">${rotulo}</span>
        <span class="val-input-wrapper"><input type="text" class="val-input val-input-ic" value="" placeholder="número ou nome (ex.: v10)" autocomplete="off"></span>
    </span>`;
}

function ligarCamposDominioS(li) {
    if (!li) return;
    const sel = li.querySelector('.val-input-laplace');
    const box = li.querySelector('.src-val-s');
    const sync = () => { if (sel && box) box.dataset.laplace = sel.value || 'degrau'; };
    if (sel && !sel.dataset.ligadoS) {
        sel.addEventListener('change', sync);
        sel.dataset.ligadoS = '1';
    }
    sync();
}

function aplicarSufixosValor(valRaw) {
    if (!valRaw || !String(valRaw).trim()) return valRaw;
    return String(valRaw)
        .replace(/k/g, '*1000')
        .replace(/M/g, '*1000000')
        .replace(/m/g, '*0.001')
        .replace(/u/g, '*0.000001')
        .replace(/n/g, '*0.000000001')
        .replace(/p/g, '*0.000000000001');
}

/**
 * Sincroniza classe no body, painéis de AC/s e persistência do modo.
 */
function sincronizarModoSimulacao() {
    const modo = getModoSimulacao();
    const ac = modo === 'AC';
    const sdom = modo === 'S';
    document.body.classList.toggle('modo-ac', ac);
    document.body.classList.toggle('modo-s', sdom);
    const painel = document.getElementById('painelConfigAc');
    if (painel) painel.hidden = !ac;
    const painelS = document.getElementById('painelConfigS');
    if (painelS) painelS.hidden = !sdom;
    document.querySelectorAll('.modo-sim-btn').forEach(btn => {
        const on = btn.dataset.modo === modo;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    try {
        localStorage.setItem('simModo', modo);
    } catch (e) { /* ignore */ }
    if (typeof window !== 'undefined' && window.Placa && typeof window.Placa.aoMudarModo === 'function') {
        window.Placa.aoMudarModo();
    }
}

function anexarListenersValorFonte(li, tipo) {
    li.querySelectorAll('.val-input-dc, .val-input-mod, .val-input-fase').forEach(inp => {
        inp.addEventListener('input', function() {
            validarInputValor(this, tipo);
        });
        inp.addEventListener('blur', function() {
            validarInputValor(this, tipo);
        });
    });
}

/**
 * Adiciona um componente à interface com base nos parâmetros especificados.
 * @param {string} tipo - O tipo de componente ('Resistor', 'VoltageSource', 'VCVS', etc).
 * @param {?string} nomeFixo - Um nome pré-definido para o componente, se existir.
 * @param {?Array<number>} nosInput - Array de nós para o componente, por exemplo: [1,0] para fontes e resistores; [out+,out-,in+,in-] para VCVS/VCCS; [out+,out-] para CCVS/CCCS.
 * @param {?string|number} val - O valor do componente (resistência, tensão, ganho...).
 * @param {?string} alvo - Para CCVS/CCCS: nome do componente alvo da corrente de controle (ex.: R1).
 * @returns {void}
 */
function add(tipo, nomeFixo=null, nosInput=null, val=null, alvo=null) {
    const lista = document.getElementById('listaComponentes');
    const uid = idCounter++;
    const idx = proximoIndiceTipo(tipo);
    const li = document.createElement('li');
    li.className = `comp-item type-${tipo}`;
    li.dataset.tipo = tipo;
    li.dataset.uid = 'cuid-' + uid;

    // Setups dos nomes, rótulos, e quantidade/ordem de nós por tipo
    let label = 'Ω'; let nome = `R${idx}`; let valLabel = "Val";
    let nA=1, nB=0, nC=1, nD=0;
    if(Array.isArray(nosInput)) {
        nA=nosInput[0]; nB=nosInput[1];
        if(nosInput.length>2) { nC=nosInput[2]; nD=nosInput[3]; }
    } else if (nosInput !== null) {
        nA = arguments[2]; nB = arguments[3];
    }

    let inputsNos = `
        <input type="number" class="no-a" value="${escapeAttr(nA)}" min="0" style="width:35px" placeholder="no+">
        <input type="number" class="no-b" value="${escapeAttr(nB)}" min="0" style="width:35px" placeholder="no-">`;

    if (tipo === 'VoltageSource') { label='V'; nome=`V${idx}`; }
    if (tipo === 'CurrentSource') { label='A'; nome=`I${idx}`; }
    if (tipo === 'Capacitor') { label='C'; nome=`C${idx}`; }
    if (tipo === 'Inductor') { label='L'; nome=`L${idx}`; }
    if (tipo === 'VCVS') {
        label = 'G';
        nome = `E${idx}`;
        valLabel = 'Ganho';
        inputsNos = `
        <span style="font-size:0.7em; color:#9b59b6;">Out:</span>
        <input type="number" class="no-a" value="${escapeAttr(nA)}" style="width:30px">
        <input type="number" class="no-b" value="${escapeAttr(nB)}" style="width:30px">
        <span style="font-size:0.7em; color:#9b59b6;">In:</span>
        <input type="number" class="no-c" value="${escapeAttr(nC)}" style="width:30px">
        <input type="number" class="no-d" value="${escapeAttr(nD)}" style="width:30px">`;
    }
    if (tipo === 'VCCS') {
        label = 'G';
        nome = `G${idx}`;
        valLabel = 'Transcond.';
        inputsNos = `
        <span style="font-size:0.7em; color:#9b59b6;">Out:</span>
        <input type="number" class="no-a" value="${escapeAttr(nA)}" style="width:30px">
        <input type="number" class="no-b" value="${escapeAttr(nB)}" style="width:30px">
        <span style="font-size:0.7em; color:#9b59b6;">In:</span>
        <input type="number" class="no-c" value="${escapeAttr(nC)}" style="width:30px">
        <input type="number" class="no-d" value="${escapeAttr(nD)}" style="width:30px">`;
    }
    if (tipo === 'CCVS') {
        label = 'H';
        nome = `H${idx}`;
        valLabel = 'Transres.';
        inputsNos = `
        <span style="font-size:0.7em; color:#9b59b6;">Out:</span>
        <input type="number" class="no-a" value="${escapeAttr(nA)}" style="width:30px">
        <input type="number" class="no-b" value="${escapeAttr(nB)}" style="width:30px">
        <input type="text" class="alvo-comp" placeholder="Comp. Alvo (ex: R1)">`;
    }
    if (tipo === 'CCCS') {
        label = 'F';
        nome = `F${idx}`;
        valLabel = 'Ganho';
        inputsNos = `
        <span style="font-size:0.7em; color:#9b59b6;">Out:</span>
        <input type="number" class="no-a" value="${escapeAttr(nA)}" style="width:30px">
        <input type="number" class="no-b" value="${escapeAttr(nB)}" style="width:30px">
        <input type="text" class="alvo-comp" placeholder="Comp. Alvo (ex: R1)">`;
    }
    if (tipo === 'Transformer') {
        // FASE 5.2: trafo ideal com 4 terminais (primário e secundário).
        // Razão n = N1/N2 = V_pri / V_sec; backend recebe via campo "Razao".
        label = 'T';
        nome = `T${idx}`;
        valLabel = 'Razão N1/N2';
        if (nC === 1 && nD === 0) { nC = 2; nD = 0; }
        inputsNos = `
        <span class="trafo-comp-label trafo-comp-label--pri">Pri</span>
        <input type="number" class="no-a trafo-comp-no trafo-comp-no--pri" value="${escapeAttr(nA)}" min="0" style="width:30px" placeholder="+">
        <input type="number" class="no-b trafo-comp-no trafo-comp-no--pri" value="${escapeAttr(nB)}" min="0" style="width:30px" placeholder="-">
        <span class="trafo-comp-label trafo-comp-label--sec">Sec</span>
        <input type="number" class="no-c trafo-comp-no trafo-comp-no--sec" value="${escapeAttr(nC)}" min="0" style="width:30px" placeholder="+">
        <input type="number" class="no-d trafo-comp-no trafo-comp-no--sec" value="${escapeAttr(nD)}" min="0" style="width:30px" placeholder="-">`;
    }

    const defVal = defaultValPorTipo(tipo, val);
    let valorSecaoHtml = `
        <span style="font-size:0.8em; color:#999; margin-left:5px">${valLabel}</span>
        <span class="val-input-wrapper">
            <input type="text" class="val-input" value="${escapeAttr(defVal)}" data-tipo="${escapeAttr(tipo)}">
        </span>`;
    if (tipo === 'VoltageSource' || tipo === 'CurrentSource') {
        valorSecaoHtml = buildFonteIndepValorHtml(tipo, val);
    }
    if (tipo === 'Capacitor') valorSecaoHtml += htmlCondicaoInicial('v(0)');
    if (tipo === 'Inductor') valorSecaoHtml += htmlCondicaoInicial('i(0)');

    // Estrutura HTML personalizada do componente na interface
    const btnRelacionarStyle = (tipo === 'Transformer') ? 'display:none;' : '';
    li.innerHTML = `
        <span class="comp-badge">${label}</span>
        <input type="text" class="nome-comp" value="${escapeAttr(nomeFixo || nome)}" style="width:50px; font-weight:bold;">
        <div class="nodes-group">${inputsNos}</div>
        ${valorSecaoHtml}
        <button type="button" class="btn-relacionar" title="Adicionar componente relacionado (série / paralelo)" aria-label="Adicionar componente em série ou paralelo" style="${btnRelacionarStyle}">+</button>
        <button type="button" class="btn-del" aria-label="Remover componente">×</button>
    `;
    lista.appendChild(li);
    aplicarTooltipsComponente(li);
    if (tipo === 'Transformer') {
        const noA = li.querySelector('.no-a');
        const noB = li.querySelector('.no-b');
        const noC = li.querySelector('.no-c');
        const noD = li.querySelector('.no-d');
        if (noA) noA.title = 'Terminal positivo do primário. Use 0 para terra (GND).';
        if (noB) noB.title = 'Terminal negativo do primário. Use 0 para terra (GND).';
        if (noC) noC.title = 'Terminal positivo do secundário. Use 0 para terra (GND).';
        if (noD) noD.title = 'Terminal negativo do secundário. Use 0 para terra (GND).';
        const valInput = li.querySelector('.val-input');
        if (valInput) valInput.title = 'Razão de transformação n = N1/N2 = V_pri/V_sec. Aceita: "2" (decimal), "1/2" (fração) ou "1:2" (notação clássica).';
    }

    const alvoInput = li.querySelector('.alvo-comp');
    if (alvoInput && alvo != null && alvo !== '') {
        alvoInput.value = String(alvo);
    }

    if (tipo === 'VoltageSource' || tipo === 'CurrentSource') {
        anexarListenersValorFonte(li, tipo);
        if (val) {
            const dc = li.querySelector('.val-input-dc');
            const mod = li.querySelector('.val-input-mod');
            if (dc) validarInputValor(dc, tipo);
            if (mod) validarInputValor(mod, tipo);
        }
    } else {
        const valInput = li.querySelector('.val-input');
        if (valInput) {
            valInput.addEventListener('input', function() {
                validarInputValor(this, tipo);
            });
            valInput.addEventListener('blur', function() {
                validarInputValor(this, tipo);
            });
            if (val) {
                validarInputValor(valInput, tipo);
            }
        }
    }
    ligarCamposDominioS(li);
}

/**
 * Monta o payload de simulação: Config (modo DC/AC, frequência em AC) + Netlist.
 * Em AC, fontes independentes usam chaves Modulo e Fase (graus); nos demais casos, Valor.
 * Sufixos k, M, m, u, n, p aplicam-se a Valor/Modulo via aplicarSufixosValor.
 *
 * @returns {{ Config: { Modo: string, Frequencia: number }, Netlist: Array<Object> }}
 */
function gerarJSON() {
    const modo = getModoSimulacao();
    const itens = document.querySelectorAll('.comp-item');
    const netlist = [];
    const nomeComp = (item) => item.querySelector('.nome-comp').value;

    itens.forEach(item => {
        if (item.dataset.removing === '1') return;
        const tipo = item.dataset.tipo;
        const fonteIndep = tipo === 'VoltageSource' || tipo === 'CurrentSource';

        let nos = [];
        if (tipo === 'VCVS' || tipo === 'VCCS' || tipo === 'Transformer') {
            nos = [
                parseInt(item.querySelector('.no-a').value, 10),
                parseInt(item.querySelector('.no-b').value, 10),
                parseInt(item.querySelector('.no-c').value, 10),
                parseInt(item.querySelector('.no-d').value, 10)
            ];
        } else if (tipo === 'CCVS' || tipo === 'CCCS') {
            nos = [
                parseInt(item.querySelector('.no-a').value, 10),
                parseInt(item.querySelector('.no-b').value, 10)
            ];
        } else {
            nos = [
                parseInt(item.querySelector('.no-a').value, 10),
                parseInt(item.querySelector('.no-b').value, 10)
            ];
        }

        const compObj = {
            "Componente": nomeComp(item),
            "Tipo": tipo,
            "Nos": nos
        };

        if (tipo === 'Transformer') {
            // FASE 5.2: trafo ideal usa o campo "Razao" em vez de "Valor".
            const valEl = item.querySelector('.val-input');
            let razaoRaw = valEl ? valEl.value.trim() : '';
            const norm = normalizarRazaoTrafo(razaoRaw);
            compObj["Razao"] = (norm != null) ? norm : '1';
            netlist.push(compObj);
            return;
        }

        if (modo === 'S' && fonteIndep) {
            const ampIn = item.querySelector('.val-input-amp');
            const tipoIn = item.querySelector('.val-input-laplace');
            const alphaIn = item.querySelector('.val-input-alpha');
            let ampRaw = (ampIn && ampIn.value.trim()) ? ampIn.value.trim() : '';
            const tipoL = (tipoIn && tipoIn.value) ? tipoIn.value : 'degrau';
            let alphaRaw = (alphaIn && alphaIn.value.trim()) ? alphaIn.value.trim() : '';
            const normS = (bruto) => {
                if (typeof valorParametroS !== 'function') {
                    return bruto ? aplicarSufixosValor(bruto.replace(/\s+/g, '')) : bruto;
                }
                const n = valorParametroS(bruto);
                return n.ok ? n.valor : bruto.replace(/\s+/g, '');
            };
            ampRaw = normS(ampRaw);
            alphaRaw = normS(alphaRaw);
            compObj["Valor"] = ampRaw;
            const tipoApi = { degrau: 'step', impulso: 'impulse', exponencial: 'exponential' }[tipoL] || 'step';
            compObj["Laplace"] = { "Tipo": tipoApi, "Amplitude": ampRaw, "Alpha": alphaRaw };
        } else if (modo === 'AC' && fonteIndep) {
            const modIn = item.querySelector('.val-input-mod');
            const faseIn = item.querySelector('.val-input-fase');
            let modRaw = (modIn && modIn.value.trim()) ? modIn.value.trim() : '';
            let faseStr = (faseIn && faseIn.value.trim()) ? faseIn.value.trim() : '0';

            // FASE 4 (C): se o usuário escreveu o módulo em forma retangular
            // "a+bj" (ou "a+bi"), convertemos para polar antes de enviar.
            // O backend só conhece (Modulo, Fase em graus); a conveniência é
            // 100% frontend, sem mudar o contrato.
            const rect = _parseRetangular(modRaw);
            if (rect) {
                const { mod, phaseDeg } = _polarFromRect(rect.re, rect.im);
                modRaw = String(mod);
                faseStr = String(phaseDeg);
            } else if (modRaw) {
                modRaw = aplicarSufixosValor(modRaw);
            } else {
                modRaw = nomeComp(item);
            }
            // FASE 5.1: se a convenção temporal escolhida é sen, traduzimos
            // para cos equivalente (sen x = cos(x - 90°)) antes de enviar.
            faseStr = faseParaEnvio(faseStr);
            compObj["Modulo"] = modRaw;
            compObj["Fase"] = faseStr;
        } else {
            const valEl = fonteIndep
                ? item.querySelector('.val-input-dc')
                : item.querySelector('.val-input');
            let valRaw = valEl ? valEl.value.trim() : '';
            if (!valRaw) {
                valRaw = nomeComp(item);
            } else {
                valRaw = aplicarSufixosValor(valRaw);
            }
            compObj["Valor"] = valRaw;
        }

        if (modo === 'S' && (tipo === 'Capacitor' || tipo === 'Inductor')) {
            const icEl = item.querySelector('.val-input-ic');
            const icRaw = icEl ? icEl.value.trim().replace(/\s+/g, '') : '';
            const icNorm = (typeof valorParametroS === 'function') ? valorParametroS(icRaw) : null;
            const icEnvio = icNorm && icNorm.ok ? icNorm.valor : (icRaw ? aplicarSufixosValor(icRaw) : '');
            /* v0 / i0 são o contrato com o notebook da V25 estendida.
               CondicaoInicial permanece como alias, lido pelo mesmo notebook. */
            if (tipo === 'Capacitor') compObj["v0"] = icEnvio;
            else compObj["i0"] = icEnvio;
            compObj["CondicaoInicial"] = icEnvio;
        }

        if (tipo === 'CCVS' || tipo === 'CCCS') {
            const alvoEl = item.querySelector('.alvo-comp');
            compObj["Alvo"] = alvoEl ? alvoEl.value.trim() : '';
        }
        netlist.push(compObj);
    });

    const freqEl = document.getElementById('inputFrequenciaAc');
    const f = freqEl ? parseFloat(freqEl.value) : NaN;
    const config = {
        "Modo": modo,
        "Frequencia": Number.isFinite(f) ? f : 60
    };

    return { "Config": config, "Netlist": netlist };
}

function lerNosItem(item) {
    const nos = [];
    for (const sel of ['.no-a', '.no-b', '.no-c', '.no-d']) {
        const el = item.querySelector(sel);
        if (!el) break;
        const t = String(el.value ?? '').trim();
        const n = Number(t);
        nos.push(t !== '' && Number.isInteger(n) && n >= 0 ? n : NaN);
    }
    return nos;
}

/**
 * Checagens do modo s, com as mesmas frases do notebook.
 * Marca o campo que falta. Não roda em DC/AC.
 * @param {Element[]} itens
 * @returns {string[]}
 */
function mensagensValidacaoDominioS(itens) {
    if (typeof validarNetlistDominioS !== 'function') return [];
    const lista = itens.map(item => ({
        _el: item,
        Componente: (item.querySelector('.nome-comp')?.value || '').trim() || 'sem nome',
        Tipo: item.dataset.tipo,
        Nos: lerNosItem(item),
        CondicaoInicial: item.querySelector('.val-input-ic')?.value ?? '',
        Alvo: item.querySelector('.alvo-comp')?.value ?? '',
        Laplace: (item.dataset.tipo === 'VoltageSource' || item.dataset.tipo === 'CurrentSource')
            ? {
                Tipo: item.querySelector('.val-input-laplace')?.value || 'degrau',
                Amplitude: item.querySelector('.val-input-amp')?.value ?? '',
                Alpha: item.querySelector('.val-input-alpha')?.value ?? ''
            }
            : undefined
    }));
    const erros = validarNetlistDominioS(lista);
    itens.forEach(item => {
        item.querySelectorAll('.val-input-ic, .val-input-amp, .val-input-alpha, .alvo-comp, .no-c, .no-d').forEach(el => el.classList.remove('error'));
    });
    erros.forEach(e => {
        const item = lista.find(c => c.Componente === e.nome);
        if (!item) return;
        if (e.campo === 'ic') item._el.querySelector('.val-input-ic')?.classList.add('error');
        if (e.campo === 'amp') item._el.querySelector('.val-input-amp')?.classList.add('error');
        if (e.campo === 'alpha') item._el.querySelector('.val-input-alpha')?.classList.add('error');
        if (e.campo === 'alvo') item._el.querySelector('.alvo-comp')?.classList.add('error');
        if (e.campo === 'ctrl') {
            item._el.querySelector('.no-c')?.classList.add('error');
            item._el.querySelector('.no-d')?.classList.add('error');
        }
    });
    return erros.map(e => e.mensagem);
}

/**
 * Erros de topologia que impedem a resolução, em texto puro.
 * Espelha os erros do painel `validarTopologia` (nomes duplicados, terminais
 * idênticos fora do GND, Alvo de CCVS/CCCS ausente ou inexistente).
 * @returns {string[]}
 */
function errosTopologiaAtual() {
    const items = Array.from(document.querySelectorAll('.comp-item'));
    const erros = [];
    const nomeDe = it => (it.querySelector('.nome-comp')?.value || '').trim();
    const vistos = new Set();
    const dup = new Set();
    items.forEach(it => {
        const nome = nomeDe(it);
        if (!nome) return;
        if (vistos.has(nome)) dup.add(nome);
        vistos.add(nome);
    });
    dup.forEach(nome => erros.push(`Nome duplicado: ${nome}. Cada componente precisa de um nome único.`));
    items.forEach(it => {
        if (it.dataset.tipo === 'Transformer') return;
        const a = parseInt(it.querySelector('.no-a')?.value, 10);
        const b = parseInt(it.querySelector('.no-b')?.value, 10);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return;
        if (a === b && a !== 0) {
            erros.push(`${nomeDe(it) || '?'} tem terminais idênticos (curto interno no nó ${a}).`);
        }
    });
    items.forEach(it => {
        const tipo = it.dataset.tipo;
        if (tipo !== 'CCVS' && tipo !== 'CCCS') return;
        const nome = nomeDe(it) || '?';
        const alvoEl = it.querySelector('.alvo-comp');
        const alvo = alvoEl ? alvoEl.value.trim() : '';
        if (!alvo) {
            erros.push(`${nome} está sem o componente de Alvo (corrente de referência).`);
            return;
        }
        const existe = items.some(o => o !== it && nomeDe(o) === alvo);
        if (!existe) erros.push(`${nome} referencia ${alvo}, mas esse componente não existe.`);
    });
    return erros;
}

/**
 * Valida todos os componentes antes de enviar para a API.
 * Verifica se há valores negativos em Resistências ou Capacitâncias.
 * No modo s, também exige v(0)/i(0) e referência de controle resolvida.
 * @returns {Object} - {valido: boolean, erros: Array<string>}
 */
function validarAntesEnvio() {
    const erros = [];
    const itens = document.querySelectorAll('.comp-item');

    const modoAtual = getModoSimulacao();
    const modoAc = modoAtual === 'AC';
    if (modoAc) {
        const freqEl = document.getElementById('inputFrequenciaAc');
        if (freqEl) {
            const freqRaw = freqEl.value.trim();
            const freqExp = (typeof aplicarSufixosValor === 'function') ? aplicarSufixosValor(freqRaw) : freqRaw;
            const freqNum = Number(freqExp);
            if (!freqRaw || !Number.isFinite(freqNum) || freqNum <= 0) {
                erros.push('A frequência no modo AC deve ser maior que zero (f > 0).');
                freqEl.classList.add('error');
            } else {
                freqEl.classList.remove('error');
            }
        }
    }
    itens.forEach(item => {
        const tipo = item.dataset.tipo;
        const fonteIndep = tipo === 'VoltageSource' || tipo === 'CurrentSource';
        const valInput = fonteIndep
            ? (modoAc ? item.querySelector('.val-input-mod') : item.querySelector('.val-input-dc'))
            : item.querySelector('.val-input');

        if (valInput) {
            const valor = valInput.value.trim();
            const nomeC = item.querySelector('.nome-comp')?.value || 'Componente sem nome';
            if (validarValorNegativo(tipo, valor)) {
                erros.push(`${nomeC} (${tipo}): valor não pode ser negativo`);
                validarInputValor(valInput, tipo);
            } else {
                const msgZero = validarValorZeroComponente(tipo, valor, modoAtual);
                if (msgZero) {
                    erros.push(`${nomeC}: ${msgZero}`);
                    valInput.classList.add('error');
                }
            }
        }
    });

    // FASE 5.2.1 — Bloqueia o submit quando há ilhas eletricamente isoladas
    // do GND. Sem essa checagem, o backend devolve "Falha na resolução da
    // matriz" (sistema MNA singular), mensagem que confunde o usuário.
    // Aqui antecipamos com uma explicação concreta e acionável.
    const itensArr = Array.from(itens);
    const ilhas = (typeof detectarIlhasIsoladas === 'function')
        ? detectarIlhasIsoladas(itensArr)
        : [];
    ilhas.forEach(({ nos }) => {
        const lista = nos.join(', ');
        erros.push(
            `Malha eletricamente isolada do GND (nó${nos.length > 1 ? 's' : ''} ${lista}). ` +
            `Conecte essa parte do circuito ao nó 0 (GND). Se houver transformador ideal, ` +
            `o secundário precisa de uma referência de terra.`
        );
    });

    // Auditoria estrutural: nós vazios ou inválidos eram enviados como null e a
    // API respondia "Falha interna ao montar a resposta".
    itensArr.forEach(item => {
        const nos = lerNosItem(item);
        if (nos.some(n => !Number.isInteger(n) || n < 0)) {
            const nomeC = (item.querySelector('.nome-comp')?.value || '').trim() || 'Componente';
            erros.push(`${nomeC}: nó vazio ou inválido. Use números inteiros a partir de 0 (0 = GND).`);
            ['.no-a', '.no-b', '.no-c', '.no-d'].forEach(sel => {
                const el = item.querySelector(sel);
                if (!el) return;
                const t = String(el.value ?? '').trim();
                const n = Number(t);
                if (!(t !== '' && Number.isInteger(n) && n >= 0)) el.classList.add('error');
            });
        }
    });

    // Auditoria estrutural: valor em branco era enviado como o nome do componente
    // (ex.: "R1"), e a API respondia que o nome não é um número válido.
    itensArr.forEach(item => {
        const tipo = item.dataset.tipo;
        if (!tipo || tipo === 'Transformer' || tipo === 'GND') return;
        const fonteIndep = tipo === 'VoltageSource' || tipo === 'CurrentSource';
        const modoAtual = getModoSimulacao();
        let input = null;
        if (fonteIndep && modoAtual === 'S') input = item.querySelector('.val-input-amp');
        else if (fonteIndep && modoAtual === 'AC') input = item.querySelector('.val-input-mod');
        else if (fonteIndep) input = item.querySelector('.val-input-dc');
        else input = item.querySelector('.val-input');
        if (input && input.value.trim() === '') {
            const nomeC = (item.querySelector('.nome-comp')?.value || '').trim() || 'Componente';
            erros.push(`${nomeC}: valor em branco. Informe o valor do componente.`);
            input.classList.add('error');
        }
    });

    // Auditoria estrutural: erros de topologia (nome duplicado, curto interno,
    // Alvo inexistente) apareciam no painel, mas o envio seguia mesmo assim.
    errosTopologiaAtual().forEach(msg => erros.push(msg));

    if (getModoSimulacao() === 'S') {
        erros.push(...mensagensValidacaoDominioS(itensArr));
    } else if (typeof valorNumericoDcAc === 'function') {
        itensArr.forEach(item => {
            const tipo = item.dataset.tipo;
            if (!tipo || tipo === 'Transformer' || tipo === 'GND') return;
            const fonteIndep = tipo === 'VoltageSource' || tipo === 'CurrentSource';
            const campos = fonteIndep
                ? (modoAc
                    ? [['Módulo', item.querySelector('.val-input-mod'), true], ['Fase', item.querySelector('.val-input-fase'), false]]
                    : [['Valor', item.querySelector('.val-input-dc'), false]])
                : [['Valor', item.querySelector('.val-input'), false]];
            campos.forEach(([rotulo, input, retangular]) => {
                if (!input) return;
                const valor = input.value.trim();
                if (!valor) return;
                const ok = valorNumericoDcAc(valor) || (retangular && _parseRetangular(valor));
                if (ok) return;
                const nomeC = item.querySelector('.nome-comp')?.value || 'Componente';
                erros.push(`${nomeC}: em ${modoAc ? 'AC' : 'DC'} o campo ${rotulo} precisa ser numérico.`);
                input.classList.add('error');
            });
        });
    }

    return {
        valido: erros.length === 0,
        erros: erros
    };
}

/**
 * Tabela de prefixos SI usada por `formatMagnitudeEng`.
 * Ordem decrescente: o primeiro prefixo cuja base é <= |valor| ganha.
 */
const ENG_PREFIXES = [
    { v: 1e12, s: 'T' },
    { v: 1e9,  s: 'G' },
    { v: 1e6,  s: 'M' },
    { v: 1e3,  s: 'k' },
    { v: 1,    s: ''  },
    { v: 1e-3, s: 'm' },
    { v: 1e-6, s: 'µ' },
    { v: 1e-9, s: 'n' },
    { v: 1e-12,s: 'p' }
];

/**
 * Converte um número para notação de engenharia (mantissa em [1, 1000)) com
 * 3 algarismos significativos e o prefixo SI correspondente.
 *
 * - 0.0015   -> { mantissa: '1.50', prefix: 'm' }
 * - 3000     -> { mantissa: '3.00', prefix: 'k' }
 * - 20       -> { mantissa: '20.0', prefix: ''  }
 * - 1234567  -> { mantissa: '1.23', prefix: 'M' }
 * - 5e-7     -> { mantissa: '500',  prefix: 'n' }
 * - 0        -> { mantissa: '0',    prefix: ''  }
 *
 * @param {number} num
 * @returns {{mantissa:string, prefix:string}}
 */
function formatMagnitudeEng(num) {
    if (!Number.isFinite(num)) return { mantissa: String(num), prefix: '' };
    const abs = Math.abs(num);
    if (abs === 0) return { mantissa: '0', prefix: '' };
    const sign = num < 0 ? '-' : '';
    const rounded = Number(abs.toPrecision(3));
    let selected = ENG_PREFIXES[ENG_PREFIXES.length - 1];
    for (const p of ENG_PREFIXES) {
        if (rounded >= p.v) { selected = p; break; }
    }
    const mantissa = rounded / selected.v;
    return { mantissa: sign + mantissa.toPrecision(3), prefix: selected.s };
}

/**
 * Formata uma fase (em graus) com no máximo 2 casas decimais, removendo zeros
 * e ponto desnecessários ao final.
 *
 * - 60.0   -> '60'
 * - -97.38 -> '-97.38'
 * - -8.2   -> '-8.2'
 *
 * @param {number} fase
 * @returns {string}
 */
function formatFaseLimpa(fase) {
    if (!Number.isFinite(fase)) return String(fase);
    return String(parseFloat(fase.toFixed(2)));
}

/**
 * Reformata um par (ValorNumerico, Unidade) vindo da API para notação de
 * engenharia com prefixo SI concatenado à unidade.
 *
 * - ('0.0015 ∠ -8.2°', 'A') -> { valor: '1.50 ∠ -8.2°', unidade: 'mA' }
 * - ('3000.', 'V')          -> { valor: '3.00',         unidade: 'kV' }
 * - ('20. ∠ 60.°', 'V')     -> { valor: '20.0 ∠ 60°',   unidade: 'V'  }
 *
 * Se o valor não puder ser interpretado, devolve a string original.
 *
 * @param {string} valorStr
 * @param {string} unidade
 * @returns {{valor:string, unidade:string}}
 */
function formatarResultadoEng(valorStr, unidade, deslocFaseGraus = 0) {
    const polar = parsePolar(valorStr);
    if (!polar) return { valor: valorStr, unidade: unidade || '' };
    const isPolar = /[\u2220<]/.test(String(valorStr || ''));
    if (isPolar) {
        const { mantissa, prefix } = formatMagnitudeEng(polar.mod);
        const fase = formatFaseLimpa(polar.fase + deslocFaseGraus);
        return { valor: `${mantissa} ∠ ${fase}°`, unidade: prefix + (unidade || '') };
    }
    const signed = polar.fase === 180 ? -polar.mod : polar.mod;
    const { mantissa, prefix } = formatMagnitudeEng(signed);
    return { valor: mantissa, unidade: prefix + (unidade || '') };
}

/**
 * FASE 6 — Gera um tooltip multi-linha com o mesmo valor expresso em
 * algumas escalas SI vizinhas (M, k, base, m, µ), facilitando a leitura
 * sem precisar fazer cálculo mental.
 *
 * Exemplos:
 *   30 V          → "30 V\n0.030 kV\n30000 mV"
 *   1.5 ∠ -8.2° A → "1.5 A ∠ -8.2°\n1500 mA ∠ -8.2°\n0.0015 kA ∠ -8.2°"
 *
 * @param {string} valorStr
 * @param {string} unidade
 * @param {number} deslocFaseGraus
 * @returns {string} Texto pronto para o atributo title (com \n).
 */
function _gerarTooltipUnidadesAlternativas(valorStr, unidade, deslocFaseGraus = 0) {
    const polar = parsePolar(valorStr);
    if (!polar) return '';
    if (!Number.isFinite(polar.mod) || polar.mod === 0) return '';

    const u = String(unidade || '').trim();
    const isPolar = /[\u2220<]/.test(String(valorStr || ''));
    const fase = formatFaseLimpa(polar.fase + deslocFaseGraus);

    // Escolhe 3 escalas vizinhas à melhor para essa magnitude
    const ENG = [
        { v: 1e9, s: 'G' }, { v: 1e6, s: 'M' }, { v: 1e3, s: 'k' },
        { v: 1, s: '' },
        { v: 1e-3, s: 'm' }, { v: 1e-6, s: 'µ' }, { v: 1e-9, s: 'n' }
    ];
    let bestIdx = ENG.length - 1;
    for (let i = 0; i < ENG.length; i++) {
        if (polar.mod >= ENG[i].v) { bestIdx = i; break; }
    }
    const desejados = [];
    for (let off = -1; off <= 1; off++) {
        const idx = bestIdx + off;
        if (idx >= 0 && idx < ENG.length) desejados.push(ENG[idx]);
    }
    if (!desejados.length) return '';

    const sinal = (isPolar || polar.fase !== 180) ? 1 : -1;
    const formatNum = (n) => {
        const abs = Math.abs(n);
        if (abs === 0) return '0';
        if (abs >= 1000 || abs < 0.001) return n.toPrecision(3);
        const s = abs.toPrecision(3);
        return n < 0 ? '-' + s : s;
    };

    const linhas = desejados.map(p => {
        const num = sinal * polar.mod / p.v;
        const txt = formatNum(num);
        const sufixo = p.s + u;
        return isPolar ? `${txt} ${sufixo} ∠ ${fase}°` : `${txt} ${sufixo}`;
    });
    return 'Equivalente em outras escalas:\n' + linhas.join('\n');
}

/* ============================================================
 * FASE 5.1 — Fontes senoidais (frontend-only)
 *
 * O backend já trabalha com fasores cos(ωt+φ). Esta fase adiciona o
 * seletor de convenção temporal: o aluno pode escolher cos (padrão de
 * engenharia elétrica) ou sen. Internamente, se convencao = "sen",
 * subtraímos 90° da fase antes de enviar (sen x = cos(x - 90°)) e
 * somamos 90° na fase ao exibir os resultados. O backend continua
 * achando que tudo é cos — contrato JSON intacto.
 * ============================================================ */

/**
 * Lê o radio do painel #painelConfigAc. Default: 'cos'.
 * @returns {'cos'|'sen'}
 */
function getConvencaoTemporal() {
    const el = document.querySelector('input[name="convencaoSeno"]:checked');
    return el && el.value === 'sen' ? 'sen' : 'cos';
}

/**
 * Aplica a convenção temporal sobre uma fase de entrada (digitada pelo
 * usuário). Em 'sen', subtrai 90° para a forma cos equivalente que o
 * backend espera. Aceita string ou número; devolve string.
 *
 * @param {string|number} faseDigitada - Fase em graus.
 * @returns {string}
 */
function faseParaEnvio(faseDigitada) {
    const num = parseFloat(faseDigitada);
    if (!Number.isFinite(num)) return String(faseDigitada);
    if (getConvencaoTemporal() === 'sen') return String(num - 90);
    return String(num);
}

/**
 * Deslocamento (em graus) a ser somado às fases que vêm do backend,
 * antes de exibir, para reverter à convenção do usuário.
 * @returns {number}
 */
function deslocFaseConvencao() {
    return getConvencaoTemporal() === 'sen' ? 90 : 0;
}

/**
 * Sincroniza estado dos radios cos/sen com localStorage. Como a fase
 * exibida em "Resultados Finais", o "Diagrama Fasorial" e "Ondas no
 * tempo" depende da convenção corrente, limpamos os resultados ao
 * trocar para evitar leitura ambígua — o usuário re-clica em Analisar.
 */
function sincronizarConvencaoTemporal() {
    const conv = getConvencaoTemporal();
    try { localStorage.setItem('simConvencaoSeno', conv); } catch (e) { /* ignore */ }
    const divRes = document.getElementById('resultado');
    if (divRes && divRes.innerHTML.trim() !== '') {
        divRes.innerHTML = '<div class="card" style="border-left:5px solid #f39c12;"><p style="margin:0; color:var(--text-primary);">Convenção temporal alterada — clique em <strong>Resolução do Circuito</strong> (ou Ctrl+Enter) para recalcular com a nova convenção.</p></div>';
    }
}

/**
 * Calcula amostras V(t) = |V|·cos(ωt+φ) (ou ·sen) para plot temporal.
 * Devolve um array de pontos {t, v} cobrindo dois períodos.
 *
 * @param {number} mod - Amplitude.
 * @param {number} faseDeg - Fase em graus (na convenção do usuário).
 * @param {number} f - Frequência em Hz.
 * @param {'cos'|'sen'} conv - Convenção temporal.
 * @param {number} nPts - Quantidade de amostras (default 200).
 * @returns {Array<{t:number, v:number}>}
 */
function _ondaTemporalSamples(mod, faseDeg, f, conv, nPts = 200) {
    const T = f > 0 ? 1 / f : 1;
    const tMax = 2 * T;
    const omega = 2 * Math.PI * f;
    const fnTrig = conv === 'sen' ? Math.sin : Math.cos;
    const faseRad = faseDeg * Math.PI / 180;
    const pts = [];
    for (let i = 0; i <= nPts; i++) {
        const t = (i / nPts) * tMax;
        pts.push({ t, v: mod * fnTrig(omega * t + faseRad) });
    }
    return pts;
}

/**
 * Chave estável de uma curva de onda temporal.
 * @param {{tipo:string, local:string}} o
 * @returns {string}
 */
function _ondaKey(o) {
    return `${o.tipo}|${o.local}`;
}

/**
 * Máxima amplitude entre ondas visíveis de um painel.
 * @param {Array<{mod:number, tipo:string, local:string}>} fasores
 * @param {Object<string, boolean>} togglesSalvos
 * @returns {?number}
 */
function _ondaYMaxVisivel(fasores, togglesSalvos) {
    let max = 0;
    let any = false;
    fasores.forEach(o => {
        if (togglesSalvos[_ondaKey(o)] === false) return;
        any = true;
        if (o.mod > max) max = o.mod;
    });
    return any && max > 0 ? max : null;
}

/**
 * Monta o SVG de um painel (só tensões ou só correntes) com escala própria.
 *
 * @param {Array<{mod:number, faseUsr:number, local:string, unidade:string, tipo:string}>} fasores
 * @param {object} opts
 * @returns {{ html: string, vazio: boolean }}
 */
function _buildOndaPanelSvg(fasores, opts) {
    const { f, conv, togglesSalvos, cor, W = 720, H = 190 } = opts;
    const vMax = _ondaYMaxVisivel(fasores, togglesSalvos);
    if (!vMax) return { html: '', vazio: true };

    const padL = 50, padR = 14, padT = 18, padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const T = 1 / f;
    const tMax = 2 * T;
    const xScale = (t) => padL + (t / tMax) * innerW;
    const yScale = (v) => padT + innerH / 2 - (v / vMax) * (innerH / 2 - 4);

    const eixos = `
        <line x1="${padL}" y1="${padT + innerH / 2}" x2="${padL + innerW}" y2="${padT + innerH / 2}" stroke="var(--z-axis, #bdc3c7)" stroke-width="1"/>
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}" stroke="var(--z-axis, #bdc3c7)" stroke-width="1"/>`;

    const gridT = [0, 0.5, 1, 1.5, 2].map(k => {
        const t = k * T;
        const x = xScale(t);
        const lbl = k === 0 ? '0' : (k === 1 ? 'T' : (k === 2 ? '2T' : (k === 0.5 ? 'T/2' : '3T/2')));
        return `
            <line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + innerH}" stroke="var(--z-axis, #bdc3c7)" stroke-width="0.5" stroke-dasharray="2 4"/>
            <text x="${x}" y="${padT + innerH + 14}" text-anchor="middle" font-size="10" fill="var(--text-secondary, #7f8c8d)">${lbl}</text>`;
    }).join('');

    const dashByIdx = (idx) => idx === 0 ? '' : (idx % 3 === 1 ? '6 4' : (idx % 3 === 2 ? '2 3' : '8 2 2 2'));
    const paths = fasores.map((o, i) => {
        const pts = _ondaTemporalSamples(o.mod, o.faseUsr, f, conv, 240);
        const d = pts.map((p, k) => (k === 0 ? 'M ' : 'L ') + xScale(p.t).toFixed(2) + ',' + yScale(p.v).toFixed(2)).join(' ');
        const dash = dashByIdx(i);
        const key = _ondaKey(o);
        const escondido = togglesSalvos[key] === false;
        return `<path class="onda-path${escondido ? ' onda-hidden' : ''}" data-onda-key="${escapeXml(key)}" d="${d}" fill="none" stroke="${cor}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''} opacity="0.92"/>`;
    }).join('');

    const yLabels = [vMax, vMax / 2, 0, -vMax / 2, -vMax].map(v => {
        const y = yScale(v);
        const { mantissa, prefix } = formatMagnitudeEng(Math.abs(v));
        const txt = v === 0 ? '0' : `${v < 0 ? '−' : ''}${mantissa}${prefix ? ' ' + prefix : ''}`;
        return `<text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="var(--text-secondary, #7f8c8d)">${txt}</text>`;
    }).join('');

    return {
        html: `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="xMidYMid meet">${eixos}${gridT}${yLabels}${paths}</svg>`,
        vazio: false
    };
}

/**
 * Redesenha os painéis V/I com escala baseada apenas nas ondas visíveis.
 * @param {HTMLElement} card
 */
function _reflowOndasCard(card) {
    const st = card._ondaState;
    if (!st) return;
    const toggles = _carregarOndaToggles();
    const paineis = [
        { tipo: 'V', titulo: 'Tensões', cor: '#e74c3c', vazio: 'Nenhuma tensão selecionada.' },
        { tipo: 'I', titulo: 'Correntes', cor: '#27ae60', vazio: 'Nenhuma corrente selecionada.' }
    ];

    paineis.forEach(({ tipo, titulo, cor, vazio }) => {
        const painel = card.querySelector(`[data-onda-painel="${tipo}"]`);
        if (!painel) return;
        const wrap = painel.querySelector('.onda-svg-wrap');
        const fasTipo = st.fasores.filter(o => o.tipo === tipo);
        if (!fasTipo.length) {
            painel.classList.add('onda-painel--vazio');
            if (wrap) wrap.innerHTML = '';
            return;
        }
        const built = _buildOndaPanelSvg(fasTipo, {
            f: st.f,
            conv: st.conv,
            togglesSalvos: toggles,
            cor,
            W: st.W,
            H: st.H
        });
        if (built.vazio) {
            painel.classList.add('onda-painel--vazio');
            if (wrap) wrap.innerHTML = `<p class="onda-painel-vazio">${vazio}</p>`;
        } else {
            painel.classList.remove('onda-painel--vazio');
            if (wrap) wrap.innerHTML = built.html;
        }
        const tituloEl = painel.querySelector('.onda-painel-titulo');
        if (tituloEl) tituloEl.textContent = titulo;
    });
}

/**
 * Renderiza o card "Ondas no tempo V(t), I(t)" na aba Resultados.
 * Recebe os resultados (já com a fase NA convenção do usuário) e
 * desenha um SVG com cada onda sobreposta, cores separando V e I.
 *
 * Só faz sentido em AC; em DC retorna sem efeito.
 *
 * @param {Array<{Local:string, ValorNumerico:string, Unidade:string}>} resultados
 * @param {HTMLElement} container
 * @returns {void}
 */
function renderOndasTemporais(resultados, container) {
    if (getModoSimulacao() !== 'AC') return;
    if (!Array.isArray(resultados) || !resultados.length) return;
    const freqEl = document.getElementById('inputFrequenciaAc');
    const f = freqEl ? parseFloat(freqEl.value) : NaN;
    if (!Number.isFinite(f) || f <= 0) return;
    const conv = getConvencaoTemporal();
    const desloc = deslocFaseConvencao();

    const fasores = [];
    resultados.forEach(r => {
        const p = parsePolar(r.ValorNumerico);
        if (!p || !(p.mod > 0)) return;
        fasores.push({
            mod: p.mod,
            faseUsr: p.fase + desloc,
            local: String(r.Local || ''),
            unidade: r.Unidade || '',
            tipo: classificarFasor(r)
        });
    });
    if (!fasores.length) return;

    const W = 720, H = 190;
    const togglesSalvos = _carregarOndaToggles();
    const T = 1 / f;

    const corV = '#e74c3c';
    const corI = '#27ae60';

    const titulo = conv === 'sen' ? `V(t) = A·sen(ωt + φ)` : `V(t) = A·cos(ωt + φ)`;
    const subtitulo = `ω = 2π·${f} ≈ ${(2 * Math.PI * f).toPrecision(4)} rad/s &nbsp;·&nbsp; T = 1/f ≈ ${(1000 * T).toPrecision(3)} ms`;

    const itemLeg = (o, color) => {
        const { mantissa, prefix } = formatMagnitudeEng(o.mod);
        const fase = formatFaseLimpa(o.faseUsr);
        const trig = conv === 'sen' ? 'sen' : 'cos';
        const key = _ondaKey(o);
        const checked = togglesSalvos[key] !== false;
        return `<label class="onda-legend-item" data-onda-key="${escapeXml(key)}" data-onda-tipo="${o.tipo}">
            <input type="checkbox" class="onda-toggle" ${checked ? 'checked' : ''} aria-label="Mostrar/ocultar ${escapeXml(o.local)}"/>
            <span class="fasor-legend-dot" style="background:${color}"></span>
            <span class="fasor-legend-name">${escapeXml(o.local)}</span>
            <span class="fasor-legend-val">${mantissa}${prefix ? ' ' + prefix : ''} ${trig}(ωt + ${fase}°) ${escapeXml(o.unidade)}</span>
        </label>`;
    };
    const legV = fasores.filter(o => o.tipo === 'V').map(o => itemLeg(o, corV)).join('');
    const legI = fasores.filter(o => o.tipo === 'I').map(o => itemLeg(o, corI)).join('');

    const card = document.createElement('div');
    card.className = 'card card-ondas';
    card.innerHTML = `
        <h3 class="section-title">6. Ondas no tempo</h3>
        <p class="onda-subtitulo">${titulo} &nbsp;·&nbsp; ${subtitulo}</p>
        <p class="onda-escala-nota">Tensões e correntes usam <strong>escalas independentes</strong> (painéis separados), pois magnitudes em V e A não são comparáveis no mesmo eixo.</p>
        <div class="onda-controles">
            <span class="onda-controles-label">Mostrar:</span>
            <button type="button" class="onda-controle-btn" data-onda-acao="todas">Todas</button>
            <button type="button" class="onda-controle-btn" data-onda-acao="so-v">Só Tensões</button>
            <button type="button" class="onda-controle-btn" data-onda-acao="so-i">Só Correntes</button>
            <button type="button" class="onda-controle-btn" data-onda-acao="nenhuma">Nenhuma</button>
        </div>
        <div class="onda-paineis">
            <div class="onda-painel" data-onda-painel="V">
                <div class="onda-painel-titulo" style="color:${corV}">Tensões</div>
                <div class="onda-svg-wrap"></div>
            </div>
            <div class="onda-painel" data-onda-painel="I">
                <div class="onda-painel-titulo" style="color:${corI}">Correntes</div>
                <div class="onda-svg-wrap"></div>
            </div>
        </div>
        <div class="onda-legenda-grid">
            ${legV ? `<div class="onda-legenda-col"><div class="onda-legenda-titulo" style="color:${corV}">Tensões</div>${legV}</div>` : ''}
            ${legI ? `<div class="onda-legenda-col"><div class="onda-legenda-titulo" style="color:${corI}">Correntes</div>${legI}</div>` : ''}
        </div>
        <p class="onda-nota">Clique nos itens da legenda para mostrar/esconder cada onda — sua escolha é lembrada na próxima análise. O eixo Y de cada painel ajusta-se às ondas visíveis. As ondas cobrem dois períodos completos (0 a 2T).</p>
    `;
    card._ondaState = { fasores, f, conv, W, H };
    container.appendChild(card);
    _reflowOndasCard(card);
    _setupOndaTogglesInteratividade(card);
}

/* ============================================================
 * FASE 6 — Interatividade do card "Ondas no tempo"
 * ============================================================ */

const _ONDA_TOGGLES_KEY = 'simulador-circuitos:ondas-toggles';

/**
 * Lê o estado dos toggles salvos no localStorage.
 * Estrutura: { "V|R1": true, "I|T1_p": false, ... } (true = visível, false = oculto)
 *
 * @returns {Object<string, boolean>}
 */
function _carregarOndaToggles() {
    try {
        const raw = localStorage.getItem(_ONDA_TOGGLES_KEY);
        if (!raw) return {};
        const obj = JSON.parse(raw);
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) { return {}; }
}

/**
 * Salva o estado dos toggles. Falha silenciosa se localStorage estiver indisponível.
 *
 * @param {Object<string, boolean>} mapa
 */
function _salvarOndaToggles(mapa) {
    try {
        localStorage.setItem(_ONDA_TOGGLES_KEY, JSON.stringify(mapa));
    } catch (_) { /* quota exceeded ou modo privado: aceitamos perder a preferência */ }
}

/**
 * Aplica a interatividade do card de Ondas:
 *  - Marcar/desmarcar checkbox da legenda mostra/esconde o path correspondente
 *  - Botões "Todas / Só V / Só I / Nenhuma" agem sobre o conjunto
 *  - Cada mudança é persistida no localStorage para sobreviver a F5
 *
 * @param {HTMLElement} card raiz do card recém-criado
 */
function _setupOndaTogglesInteratividade(card) {
    if (!card) return;

    const atualizarLegenda = (key, visivel) => {
        const item = card.querySelector(`label.onda-legend-item[data-onda-key="${CSS.escape(key)}"]`);
        if (item) item.classList.toggle('is-off', !visivel);
    };
    const persistir = (key, visivel) => {
        const mapa = _carregarOndaToggles();
        if (visivel) delete mapa[key];
        else mapa[key] = false;
        _salvarOndaToggles(mapa);
        _reflowOndasCard(card);
    };

    card.querySelectorAll('label.onda-legend-item').forEach(item => {
        const key = item.dataset.ondaKey;
        const cb = item.querySelector('input.onda-toggle');
        if (!cb) return;
        if (!cb.checked) item.classList.add('is-off');
        cb.addEventListener('change', () => {
            atualizarLegenda(key, cb.checked);
            persistir(key, cb.checked);
        });
    });

    card.querySelectorAll('button.onda-controle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const acao = btn.dataset.ondaAcao;
            const mapa = _carregarOndaToggles();
            card.querySelectorAll('label.onda-legend-item').forEach(item => {
                const tipo = item.dataset.ondaTipo;
                const cb = item.querySelector('input.onda-toggle');
                if (!cb) return;
                let novo;
                if (acao === 'todas') novo = true;
                else if (acao === 'nenhuma') novo = false;
                else if (acao === 'so-v') novo = (tipo === 'V');
                else if (acao === 'so-i') novo = (tipo === 'I');
                if (cb.checked === novo) return;
                cb.checked = novo;
                atualizarLegenda(item.dataset.ondaKey, novo);
                const key = item.dataset.ondaKey;
                if (novo) delete mapa[key];
                else mapa[key] = false;
            });
            _salvarOndaToggles(mapa);
            _reflowOndasCard(card);
        });
    });
}

/* ============================================================
 * FASE 4 — Modelagem matemática de complexos (frontend-only)
 *
 * O backend (IC_1905.nb) já modela Z_C = 1/(jωC) e Z_L = jωL ao montar
 * as equações MNA. Este bloco apenas torna essa matemática VISÍVEL para
 * o aluno (painel de impedâncias, tooltips no esquemático, aceitação de
 * entrada retangular "a+bj" em fontes AC). Não toca no contrato JSON
 * com o servidor.
 * ============================================================ */

/**
 * Frequência angular ω = 2πf da simulação atual. Retorna 0 em DC ou se
 * o campo de frequência estiver vazio/invalido.
 * @returns {number}
 */
function _omegaAtual() {
    if (getModoSimulacao() !== 'AC') return 0;
    const f = parseFloat(document.getElementById('inputFrequenciaAc')?.value);
    return Number.isFinite(f) ? 2 * Math.PI * f : 0;
}

/**
 * Converte uma string numérica com sufixo SI (k, M, m, u/µ, n, p, G) em
 * Number. Devolve NaN se a string não for um número simples.
 * Não aceita expressões — para isso use _parseRetangular.
 *
 * @param {string} s
 * @returns {number}
 */
function _parseNumeroSI(s) {
    if (s == null) return NaN;
    const t = String(s).trim();
    if (!t) return NaN;
    const m = t.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([kMmuµnpG])?\s*$/);
    if (!m) return NaN;
    const num = parseFloat(m[1]);
    const sufix = m[2] || '';
    const mult = { k: 1e3, M: 1e6, G: 1e9, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9, p: 1e-12 }[sufix];
    return num * (mult ?? 1);
}

/**
 * Tenta interpretar a string como um complexo retangular a+bj (ou a+bi).
 * Aceita as duas convenções comuns em engenharia elétrica:
 *
 *   - Notação matemática:  "5j", "-5j", "3+4j", "3-4j", "1.5e3+2j", "-3+4i"
 *   - Notação engenharia:  "j5", "-j5", "3+j4", "3-j4", "1.5e3+j2", "-3+i4"
 *
 * Cada coeficiente pode ter sufixo SI (ex.: "3k+4kj" ⇒ {re:3000, im:4000}).
 * Devolve null se a string não tiver a forma esperada (caller decide tratar
 * como número simples ou erro).
 *
 * @param {string} s
 * @returns {?{re:number, im:number}}
 */
function _parseRetangular(s) {
    if (s == null) return null;
    let t = String(s).trim().replace(/\s+/g, '').replace(/i/gi, 'j');
    if (!t || !/j/.test(t)) return null;
    // Normaliza "j5", "+j5", "-j5" para "5j", "+5j", "-5j" (engenharia → matemática)
    t = t.replace(/(^|[+\-])j(\d+\.?\d*(?:[eE][+-]?\d+)?[kMmuµnpG]?)/g, '$1$2j');
    if (!/j$/i.test(t)) return null;
    const NUM = '(?:[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?[kMmuµnpG]?)';
    const onlyImag = t.match(new RegExp(`^(${NUM})?j$`));
    if (onlyImag) {
        const raw = onlyImag[1];
        let im;
        if (raw === undefined || raw === '') im = 1;
        else if (raw === '+' || raw === '-') im = (raw === '-' ? -1 : 1);
        else im = _parseNumeroSI(raw);
        return Number.isFinite(im) ? { re: 0, im } : null;
    }
    const both = t.match(new RegExp(`^(${NUM})([+-](?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?[kMmuµnpG]?)j$`));
    if (both) {
        const re = _parseNumeroSI(both[1]);
        const im = _parseNumeroSI(both[2]);
        if (Number.isFinite(re) && Number.isFinite(im)) return { re, im };
    }
    return null;
}

/**
 * Conversão polar ↔ retangular.
 */
function _polarFromRect(re, im) {
    return { mod: Math.hypot(re, im), phaseDeg: Math.atan2(im, re) * 180 / Math.PI };
}

/**
 * Calcula a impedância de um componente passivo (R, C, L) no modo/freq
 * atuais. Retorna estrutura rica com forma simbólica, retangular e polar.
 *
 *  - DC + R    →  Z = R                       (real)
 *  - DC + C    →  Z = ∞ (aberto)              (tratado como simbólico)
 *  - DC + L    →  Z = 0 (curto)
 *  - AC + R    →  Z = R + 0j                  (ângulo 0°)
 *  - AC + C    →  Z = 1/(jωC) = 0 − j·1/(ωC)  (ângulo −90°)
 *  - AC + L    →  Z = jωL = 0 + j·ωL          (ângulo +90°)
 *
 * @param {{tipo:string, nome:string, valor:string}} comp
 * @param {number} omega
 * @returns {?{tipo:string, simbolo:string, formula:string, re:number, im:number, mod:number, phaseDeg:number, especial:?string}}
 */
function _impedanciaCompPassivo(comp, omega) {
    const modoAc = getModoSimulacao() === 'AC';
    if (comp.tipo === 'Resistor') {
        const r = _parseNumeroSI(comp.valor);
        if (!Number.isFinite(r)) return null;
        return { tipo: 'R', simbolo: 'R', formula: 'Z_R = R', re: r, im: 0, mod: r, phaseDeg: 0, especial: null };
    }
    if (comp.tipo === 'Capacitor') {
        const c = _parseNumeroSI(comp.valor);
        if (!Number.isFinite(c)) return null;
        if (!modoAc) {
            return { tipo: 'C', simbolo: 'C', formula: 'Z_C → ∞ (DC: aberto)', re: Infinity, im: 0, mod: Infinity, phaseDeg: 0, especial: 'aberto' };
        }
        if (omega === 0 || c === 0) return null;
        const im = -1 / (omega * c);
        return { tipo: 'C', simbolo: 'C', formula: 'Z_C = 1 / (jωC)', re: 0, im, mod: Math.abs(im), phaseDeg: -90, especial: null };
    }
    if (comp.tipo === 'Inductor') {
        const l = _parseNumeroSI(comp.valor);
        if (!Number.isFinite(l)) return null;
        if (!modoAc) {
            return { tipo: 'L', simbolo: 'L', formula: 'Z_L = 0 (DC: curto)', re: 0, im: 0, mod: 0, phaseDeg: 0, especial: 'curto' };
        }
        const im = omega * l;
        return { tipo: 'L', simbolo: 'L', formula: 'Z_L = jωL', re: 0, im, mod: Math.abs(im), phaseDeg: 90, especial: null };
    }
    return null;
}

/**
 * Formata um par (re, im) como string retangular em notação de engenharia
 * com sufixo SI, ex.: "3.00 k − 4.00 kj", "265 j" (im puro), "1.50 k" (real puro).
 *
 * @param {number} re
 * @param {number} im
 * @returns {string}
 */
function _fmtComplexRet(re, im) {
    if (!Number.isFinite(re)) return '∞';
    if (Math.abs(re) < 1e-15 && Math.abs(im) < 1e-15) return '0';
    const fmt = (v) => {
        const { mantissa, prefix } = formatMagnitudeEng(Math.abs(v));
        return prefix ? `${mantissa} ${prefix}` : mantissa;
    };
    if (Math.abs(re) < 1e-15) return `${im < 0 ? '−' : ''}${fmt(im)}j`;
    if (Math.abs(im) < 1e-15) return `${re < 0 ? '−' : ''}${fmt(re)}`;
    const sgnI = im < 0 ? '−' : '+';
    return `${re < 0 ? '−' : ''}${fmt(re)} ${sgnI} ${fmt(im)}j`;
}

/**
 * Formata um par (mod, fase°) em notação polar de engenharia,
 * ex.: "265 ∠ −90°", "1.50 k ∠ 0°".
 *
 * @param {number} mod
 * @param {number} phaseDeg
 * @returns {string}
 */
function _fmtPolarEng(mod, phaseDeg) {
    if (!Number.isFinite(mod)) return '∞';
    const { mantissa, prefix } = formatMagnitudeEng(mod);
    return `${prefix ? mantissa + ' ' + prefix : mantissa} ∠ ${formatFaseLimpa(phaseDeg)}°`;
}

/**
 * Gera um mini-SVG (110x110) com o diagrama de impedância no plano complexo
 * para um componente passivo. Eixos Re horizontal e Im vertical (com Im
 * crescendo para cima, ao contrário da coord. SVG).
 *
 *  - R puro     → vetor horizontal para +Re (0°)
 *  - L em AC    → vetor vertical para +Im (+90°)
 *  - C em AC    → vetor vertical para −Im (−90°)
 *  - L em DC    → ponto na origem com rótulo "Z = 0"
 *  - C em DC    → símbolo "∞" no infinito (texto)
 *
 * O vetor sempre tem comprimento gráfico fixo (40 px) — o diagrama é
 * esquemático, didático, não escalar entre componentes. O valor numérico
 * fica registrado fora do SVG (na tabela).
 *
 * @param {{re:number, im:number, mod:number, phaseDeg:number, simbolo:string, especial:?string}} z
 * @returns {string} SVG inline
 */
function _diagramaImpedanciaSvg(z) {
    const W = 110, H = 110;
    const cx = W / 2, cy = H / 2;
    const axisColor = 'var(--z-axis, #bdc3c7)';
    const vecColor = 'var(--z-vec, #c0392b)';
    const labelColor = 'var(--text-secondary, #7f8c8d)';

    if (z.especial === 'aberto') {
        return `<svg class="z-diagrama" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Z = infinito">
            <line x1="6" y1="${cy}" x2="${W - 6}" y2="${cy}" stroke="${axisColor}" stroke-width="1"/>
            <line x1="${cx}" y1="6" x2="${cx}" y2="${H - 6}" stroke="${axisColor}" stroke-width="1"/>
            <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="28" font-weight="700" fill="${vecColor}">∞</text>
            <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="9" fill="${labelColor}">DC: aberto</text>
        </svg>`;
    }
    if (z.especial === 'curto') {
        return `<svg class="z-diagrama" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Z = 0">
            <line x1="6" y1="${cy}" x2="${W - 6}" y2="${cy}" stroke="${axisColor}" stroke-width="1"/>
            <line x1="${cx}" y1="6" x2="${cx}" y2="${H - 6}" stroke="${axisColor}" stroke-width="1"/>
            <circle cx="${cx}" cy="${cy}" r="5" fill="${vecColor}"/>
            <text x="${cx + 9}" y="${cy + 4}" font-size="11" font-weight="600" fill="${vecColor}">Z = 0</text>
            <text x="${cx}" y="${H - 10}" text-anchor="middle" font-size="9" fill="${labelColor}">DC: curto</text>
        </svg>`;
    }

    const L = 40;
    let xEnd = cx, yEnd = cy;
    if (z.re === 0 && z.im > 0) yEnd = cy - L;
    else if (z.re === 0 && z.im < 0) yEnd = cy + L;
    else if (z.im === 0 && z.re > 0) xEnd = cx + L;
    else if (z.im === 0 && z.re < 0) xEnd = cx - L;
    else {
        const ang = Math.atan2(z.im, z.re);
        xEnd = cx + L * Math.cos(ang);
        yEnd = cy - L * Math.sin(ang);
    }

    const hasRe = Math.abs(z.re) > 1e-15;
    const hasIm = Math.abs(z.im) > 1e-15;
    const isMixed = hasRe && hasIm;

    let projections = '';
    if (isMixed) {
        projections = `
            <line x1="${cx}" y1="${cy}" x2="${xEnd}" y2="${cy}" stroke="${axisColor}" stroke-width="1" stroke-dasharray="3 3"/>
            <line x1="${xEnd}" y1="${cy}" x2="${xEnd}" y2="${yEnd}" stroke="${axisColor}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }

    let rotuloPonta = '';
    if (z.simbolo === 'R') rotuloPonta = `<text x="${xEnd + 4}" y="${cy - 4}" font-size="11" font-weight="700" fill="${vecColor}">R</text>`;
    else if (z.simbolo === 'L') rotuloPonta = `<text x="${cx + 6}" y="${yEnd + 6}" font-size="11" font-weight="700" fill="${vecColor}">+jX<tspan font-size="8" baseline-shift="sub">L</tspan></text>`;
    else if (z.simbolo === 'C') rotuloPonta = `<text x="${cx + 6}" y="${yEnd - 2}" font-size="11" font-weight="700" fill="${vecColor}">−jX<tspan font-size="8" baseline-shift="sub">C</tspan></text>`;

    return `<svg class="z-diagrama" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Diagrama de impedância">
        <defs>
            <marker id="z-arrow-${z.simbolo}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 8 4 L 0 8 z" fill="${vecColor}"/>
            </marker>
        </defs>
        <line x1="6" y1="${cy}" x2="${W - 6}" y2="${cy}" stroke="${axisColor}" stroke-width="1"/>
        <line x1="${cx}" y1="6" x2="${cx}" y2="${H - 6}" stroke="${axisColor}" stroke-width="1"/>
        <text x="${W - 4}" y="${cy - 3}" text-anchor="end" font-size="8" fill="${labelColor}">Re</text>
        <text x="${cx + 3}" y="9" font-size="8" fill="${labelColor}">Im</text>
        ${projections}
        <line x1="${cx}" y1="${cy}" x2="${xEnd}" y2="${yEnd}" stroke="${vecColor}" stroke-width="2.2" marker-end="url(#z-arrow-${z.simbolo})"/>
        ${rotuloPonta}
    </svg>`;
}

/**
 * Renderiza o painel "Impedâncias do circuito" (Fase 4 — meta A) com uma
 * tabela de Z em forma polar e retangular para cada R/L/C, mais um mini
 * diagrama no plano complexo (meta E). Em DC, ainda mostra R (resistivo)
 * e indica L→curto / C→aberto.
 *
 * Não emite painel se não houver componentes passivos.
 *
 * @param {HTMLElement} container - Geralmente #resultado
 */
function renderPainelImpedancias(container) {
    const modo = getModoSimulacao();
    if (modo === 'S') return;
    const omega = _omegaAtual();
    const top = getTopologiaAtual();
    const passivos = top.filter(c => c.tipo === 'Resistor' || c.tipo === 'Capacitor' || c.tipo === 'Inductor');
    if (passivos.length === 0) return;

    const freqEl = document.getElementById('inputFrequenciaAc');
    const f = freqEl ? parseFloat(freqEl.value) : NaN;
    const freqLine = modo === 'AC' && Number.isFinite(f)
        ? `f = ${f} Hz &nbsp;·&nbsp; ω = 2πf ≈ ${omega.toPrecision(4)} rad/s`
        : 'Modo DC (ω = 0)';

    let rows = '';
    passivos.forEach(c => {
        const z = _impedanciaCompPassivo(c, omega);
        if (!z) {
            rows += `<tr><td><strong>${escapeXml(c.nome)}</strong></td><td>${escapeXml(c.tipo)}</td><td colspan="4" class="z-invalido">valor inválido</td></tr>`;
            return;
        }
        let polarStr, rectStr;
        if (z.especial === 'aberto') { polarStr = '∞'; rectStr = '∞'; }
        else if (z.especial === 'curto') { polarStr = '0'; rectStr = '0'; }
        else { polarStr = _fmtPolarEng(z.mod, z.phaseDeg) + ' Ω'; rectStr = _fmtComplexRet(z.re, z.im) + ' Ω'; }
        const diagrama = _diagramaImpedanciaSvg(z);
        rows += `
            <tr>
                <td><strong>${escapeXml(c.nome)}</strong></td>
                <td>${z.simbolo} = ${escapeXml(c.valor || '?')}</td>
                <td><code class="z-formula">${escapeXml(z.formula)}</code></td>
                <td><span class="z-polar">${escapeXml(polarStr)}</span></td>
                <td><span class="z-rect">${escapeXml(rectStr)}</span></td>
                <td class="z-diagrama-cell">${diagrama}</td>
            </tr>`;
    });

    const html = `
        <div class="card card-impedancias">
            <h3 class="section-title">2. Impedâncias do circuito</h3>
            <p class="impedancias-freq">${freqLine}</p>
            <div class="impedancias-tabela-wrap">
                <table class="impedancias-table">
                    <thead><tr><th>Comp.</th><th>Valor</th><th>Fórmula</th><th>Polar (|Z| ∠ θ)</th><th>Retangular (R + jX)</th><th>Diagrama</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            <p class="impedancias-nota">
                Reatância capacitiva <code>X_C = 1/(ωC)</code>, impedância <code>Z_C = −jX_C</code>.
                Reatância indutiva <code>X_L = ωL</code>, impedância <code>Z_L = +jX_L</code>.
                Esses valores são substituídos automaticamente nas equações MNA acima.
                O <em>diagrama</em> à direita situa cada Z no plano complexo
                (eixo horizontal = parte resistiva, eixo vertical = reatância);
                R fica em <code>+Re</code>, indutor em <code>+Im</code>, capacitor em <code>−Im</code>.
            </p>
        </div>`;
    container.insertAdjacentHTML('beforeend', html);
}

/**
 * Sanitiza equações vindas do backend em modo AC para renderização AsciiMath.
 *
 * Motivação: o cleanTeX do Wolfram (IC_1905.nb) faz StringReplace["}" -> ""],
 * que elimina TODAS as chaves fechadas do output do TeXForm. Em DC isso é
 * inofensivo, mas fontes fasoriais geram saídas como
 *     20 e^{60 i {}^{\circ }}
 * que após o strip viram
 *     20 e^{60 i {{\circ
 * (chaves desbalanceadas + \circ pendurado), e o MathJax/AsciiMath renderiza
 * isso como uma sopa visual (ex: "20e^{60i{ˆ{o").
 *
 * Esta função detecta a forma corrompida e a substitui pela notação polar
 * AsciiMath /_ (que renderiza como ∠), didaticamente mais clara.
 * Não altera o backend (consome o que ele já manda).
 *
 * @param {string} eq
 * @returns {string}
 */
function limparEquacaoAC(eq) {
    let s = String(eq);
    s = s.replace(/\{*\s*\^?\s*\{*\\circ\b\s*\}*/g, '°');
    s = s.replace(/\{*\s*\^?\s*\{*\\degree\b\s*\}*/g, '°');
    s = s.replace(
        /(\d+(?:\.\d+)?)\s*e\^\{(-?\d+(?:\.\d+)?)\s*i\s*°\s*\}?/g,
        '$1 /_ ($2°)'
    );

    // Sanitização de complexos retangulares vindos do Wolfram.
    //
    // O TeXForm de algo como "5. + 3.*I" pode chegar de duas formas:
    //   (a) "v(1) = 5. , +3. i"          (vírgula espúria entre partes)
    //   (b) "v(1) = 5.\\, +3.\\, i"      (TeX thin space "\\,")
    // ... e, para complexos com parte real zero:
    //   (c) "v(2) = (0. , -26.5258i) i(C1)"
    //
    // 1) Trocamos qualquer espaço fino TeX (\\, \\; \\:) por espaço normal e
    //    removemos o negative-thin-space (\\!).
    // 2) Removemos o ponto solto ao fim de um inteiro — só remove ponto não
    //    seguido de dígito (3.14 fica intacto).
    // 3) Removemos a vírgula espúria entre número/) e sinal.
    // 4) Quando o parêntese (ou "=") abre com "0 +X" ou "0 -X", omitimos o
    //    zero real redundante para que a saída fique "(-26.5258i)" em vez de
    //    "(0 -26.5258i)" — mais limpa didaticamente.
    s = s.replace(/\\[,;:]/g, ' ');
    s = s.replace(/\\!/g, '');
    s = s.replace(/(\d+)\.(?!\d)/g, '$1');
    s = s.replace(/(\d|\))\s*,\s*([+\-])/g, '$1 $2');
    s = s.replace(/(\(|=)\s*0\s+([+\-])/g, '$1 $2');

    // FASE 5.2 — Sanitização de \frac vindo do backend.
    //
    // Quando a Razão do trafo é uma fração racional (ex.: "1/2"), o Wolfram
    // representa o coeficiente como Rational[1,2] e o TeXForm gera \frac{N}{D},
    // que é LaTeX e o AsciiMath não consegue parsear. Pior: a formatarEquacao
    // do backend faz uma substituição ingênua de chaves e às vezes corrompe
    // a string para \frac{N{D} ou \frac{N{D (sem a chave de fechamento),
    // resultando em renderização como "v(2){2".
    //
    // Aqui aceitamos as três formas e convertemos para a sintaxe nativa do
    // AsciiMath "(N)/(D)" — robusta, balanceada e tipográfica:
    //   \frac{v(2)}{2}   -> (v(2))/(2)
    //   \frac{v(2){2}    -> (v(2))/(2)
    //   \frac{v(2){2     -> (v(2))/(2)
    //
    // A regex aceita N contendo parênteses simples (v(2), i(T1_p) etc.)
    // e termina o denominador em delimitador natural (espaço, sinal, =, fim).
    s = s.replace(
        /\\frac\{([^{}]*(?:\([^)]*\)[^{}]*)*)\}?\s*\{?([^{}\s+\-=*/]+)\}?/g,
        '($1)/($2)'
    );

    // FASE 5.2 — Nomes de componente com "_" seguido de 2+ letras (ex.: R_Carga).
    // O AsciiMath interpreta "_" como subscrito de UM token: "R_Carga" vira
    // R com subscrito "C" e "arga" solto. Para nomes longos, envolvemos a
    // parte após o "_" em aspas, que o AsciiMath renderiza como texto
    // subscrito completo. Não afeta T1_p / T1_s (subscrito de 1 letra).
    s = s.replace(/([A-Za-z0-9])_([A-Za-z][A-Za-z0-9]+)\b/g, '$1_"$2"');

    return s;
}

/** Rótulos didáticos dos tipos de componente no card MNA. */
const MNA_TIPO_LABEL = {
    Resistor: 'Resistor',
    VoltageSource: 'Fonte de tensão',
    CurrentSource: 'Fonte de corrente',
    Capacitor: 'Capacitor',
    Inductor: 'Indutor',
    Transformer: 'Transformador',
    VCVS: 'VCVS',
    VCCS: 'VCCS',
    CCVS: 'CCVS',
    CCCS: 'CCCS'
};

/**
 * Normaliza id de componente (T1_p / T1_s → T1) para agrupar equações.
 * @param {string} id
 * @returns {string}
 */
function normalizarIdComponenteMNA(id) {
    return String(id).replace(/_(p|s)$/, '');
}

/**
 * Extrai o componente principal de uma equação constitutiva MNA.
 * @param {string} eq
 * @returns {string}
 */
function idComponenteEquacaoMNA(eq) {
    const ids = [...String(eq).matchAll(/\bi\s*(?:\(\s*([A-Za-z][A-Za-z0-9_]*)\s*\)|\[\s*"([A-Za-z][A-Za-z0-9_]*)"\s*\])/g)]
        .map(m => m[1] || m[2]);
    if (!ids.length) return 'outros';
    const bases = [...new Set(ids.map(normalizarIdComponenteMNA))];
    if (bases.length === 1) return bases[0];
    const pri = ids.find(n => !/_([ps])$/.test(n));
    return normalizarIdComponenteMNA(pri || ids[0]);
}

/**
 * Formata uma equação bruta da API para exibição AsciiMath.
 * @param {string} eq
 * @returns {string}
 */
function formatarEquacaoMNA(eq) {
    return limparEquacaoAC(eq).replace(/==/g, '=');
}

/**
 * Separa equações MNA em KCL (por nó) e leis constitutivas (por componente).
 * A ordem segue o backend: |NosLista| equações KCL, depois uma ou mais por componente.
 *
 * @param {string[]} equacoes - usadas para agrupar (InputForm, i["R1"] ou i(R1))
 * @param {number[]} [nosLista]
 * @param {object[]} [netlist]
 * @param {string[]} [equacoesExibir] - texto paralelo (TeX) com o mesmo comprimento
 * @returns {{ kcl: {no:number, eq:string}[], constitutivas: {id:string, tipo:string|null, eqs:string[]}[] }}
 */
function organizarEquacoesMNA(equacoes, nosLista, netlist, equacoesExibir) {
    const todas = Array.isArray(equacoes) ? equacoes : [];
    const exibir = Array.isArray(equacoesExibir) && equacoesExibir.length === todas.length
        ? equacoesExibir
        : todas;
    const nos = Array.isArray(nosLista) ? nosLista : [];
    const kclCount = nos.length > 0 && nos.length <= todas.length ? nos.length : 0;

    const kcl = [];
    for (let i = 0; i < kclCount; i++) {
        kcl.push({ no: nos[i], eq: exibir[i] });
    }

    const restantes = todas.slice(kclCount);
    const grupos = new Map();
    restantes.forEach((eq, idx) => {
        const id = idComponenteEquacaoMNA(eq);
        if (!grupos.has(id)) grupos.set(id, { id, tipo: null, eqs: [] });
        grupos.get(id).eqs.push(exibir[kclCount + idx]);
    });

    const tipoPorId = new Map();
    (netlist || []).forEach(c => {
        if (c && c.Componente) tipoPorId.set(c.Componente, c.Tipo || null);
    });
    grupos.forEach(g => { g.tipo = tipoPorId.get(g.id) || null; });

    const constitutivas = [];
    const usados = new Set();
    (netlist || []).forEach(c => {
        const id = c && c.Componente;
        if (id && grupos.has(id) && !usados.has(id)) {
            constitutivas.push(grupos.get(id));
            usados.add(id);
        }
    });
    grupos.forEach((g, id) => {
        if (!usados.has(id)) constitutivas.push(g);
    });

    return { kcl, constitutivas };
}

/**
 * Monta o HTML do card 1 — Equações do Sistema (MNA), agrupadas por nó e componente.
 *
 * @param {object} dados - Resposta da API (Equacoes, NosLista)
 * @param {object[]} listaComp - Netlist enviada ao servidor
 * @param {{ modoAc?: boolean, topPassivos?: boolean, modoS?: boolean, equacoesExibir?: string[]|null }} [opts]
 * @returns {string}
 */
function escaparHtmlTex(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function htmlFormulaMNA(eq, usarTex, modoS, nomesInc) {
    const texEq = (usarTex && nomesInc && nomesInc.length && typeof marcarIncognitasNoTex === 'function')
        ? marcarIncognitasNoTex(eq, nomesInc)
        : eq;
    if (usarTex) return `<div class="formula mna-formula">\\[ ${escaparHtmlTex(texEq)} \\]</div>`;
    if (modoS) return `<div class="formula mna-formula"><code>${escapeXml(eq)}</code></div>`;
    return `<div class="formula mna-formula">\` ${escapeXml(formatarEquacaoMNA(eq))} \`</div>`;
}

function renderCardEquacoesMNA(dados, listaComp, opts = {}) {
    const { modoAc = false, topPassivos = false, modoS = false } = opts;
    const tex = modoS && Array.isArray(opts.equacoesExibir) && opts.equacoesExibir.length === (dados.Equacoes || []).length
        ? opts.equacoesExibir
        : null;
    const usarTex = !!tex;
    const notaReatancias = modoS
        ? `<p class="mna-reatancias-nota">O desenho do circuito continua com C e L. No sistema, o capacitor entra como <code>1/(sC)</code> em série com a fonte <code>v(0)/s</code>, e o indutor como <code>sL</code> em série com <code>−L·i(0)</code>.</p>`
        : (modoAc && topPassivos)
            ? `<p class="mna-reatancias-nota">Reatâncias substituídas automaticamente: <code>Z_L = jωL</code> para indutores, <code>Z_C = 1/(jωC)</code> para capacitores. O detalhamento numérico está no painel <em>Impedâncias do circuito</em> abaixo.</p>`
            : '';

    const { kcl, constitutivas } = organizarEquacoesMNA(dados.Equacoes, dados.NosLista, listaComp, tex);
    const nomesInc = (modoS && typeof incognitasDosPassos === 'function') ? incognitasDosPassos(dados.Passos) : [];

    let html = `<div class="card card-mna">
        <h3 class="section-title">1. Equações do Sistema (MNA)</h3>
        <p class="mna-intro">O <strong>Método dos Nós</strong> monta o sistema em duas etapas: a <em>Lei das Correntes de Kirchhoff (KCL)</em> em cada nó (soma das correntes = 0) e, em seguida, a <em>lei constitutiva</em> de cada componente. O nó <strong>0</strong> é terra — sua tensão é referência (<code>v(0) = 0</code>) e não gera equação própria.</p>
        ${notaReatancias}`;

    if (kcl.length > 0) {
        html += `<section class="mna-secao mna-secao--kcl">
            <h4 class="mna-secao-titulo">Lei das Correntes (KCL) — por nó</h4>
            <p class="mna-secao-hint">Em cada nó, a soma algébrica das correntes dos ramos conectados é zero.</p>
            <div class="mna-no-grid">`;
        kcl.forEach(({ no, eq }) => {
            html += `<div class="mna-no-bloco">
                <div class="mna-no-cabecalho">
                    <span class="mna-no-badge">Nó ${escapeXml(no)}</span>
                    <span class="mna-no-legenda">tensão desconhecida <code>v(${escapeXml(no)})</code></span>
                </div>
                ${htmlFormulaMNA(eq, usarTex, modoS, nomesInc)}
            </div>`;
        });
        html += `</div></section>`;
    }

    if (constitutivas.length > 0) {
        html += `<section class="mna-secao mna-secao--const">
            <h4 class="mna-secao-titulo">Leis constitutivas — por componente</h4>
            <p class="mna-secao-hint">Relação entre tensões nos terminais e corrente de cada elemento (Ohm, fontes, reatâncias, transformador…).</p>
            <div class="mna-comp-lista">`;
        constitutivas.forEach(({ id, tipo, eqs }) => {
            const tipoLabel = (tipo && MNA_TIPO_LABEL[tipo]) ? MNA_TIPO_LABEL[tipo] : (tipo ? String(tipo) : '');
            const comp = (listaComp || []).find(c => c.Componente === id);
            const nosTxt = comp && Array.isArray(comp.Nos)
                ? `nós ${comp.Nos.map(n => escapeXml(n)).join(' → ')}`
                : '';
            const metaPartes = [];
            if (tipoLabel) metaPartes.push(escapeXml(tipoLabel));
            if (nosTxt) metaPartes.push(nosTxt);
            const meta = metaPartes.join(' · ');
            html += `<div class="mna-comp-bloco">
                <div class="mna-comp-cabecalho">
                    <span class="mna-comp-badge">${escapeXml(id)}</span>
                    ${meta ? `<span class="mna-comp-meta">${meta}</span>` : ''}
                </div>`;
            eqs.forEach(eq => {
                html += htmlFormulaMNA(eq, usarTex, modoS, nomesInc);
            });
            html += `</div>`;
        });
        html += `</div></section>`;
    }

    if (kcl.length === 0 && constitutivas.length === 0) {
        (tex || dados.Equacoes || []).forEach(eq => {
            html += htmlFormulaMNA(eq, usarTex, modoS, nomesInc);
        });
    }

    html += `</div>`;
    return html;
}

/* ============================================================
 * FASE 3.A — Diagrama Fasorial (SVG nativo)
 * Consome dados.Resultados; ativa-se apenas em modo AC.
 * ============================================================ */

/**
 * Converte uma string em coordenadas polares para {mod, fase} (fase em graus).
 * Aceita formatos: "10 ∠ 45°", "10∠45°", "10 < 45", "5.5e-3 ∠ -90°".
 * Para números puros, devolve {mod: |x|, fase: 0 (ou 180 se negativo)}.
 *
 * @param {string|number} s
 * @returns {?{mod:number, fase:number, isPolar:boolean}}
 */
function parsePolar(s) {
    if (s == null) return null;
    const str = String(s).trim();
    if (!str) return null;

    // Aceita formatos do Wolfram N[]: "10.", "10.5", ".5", "10e-3", "5.5e3"
    const numPart = '-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?';
    const reAng = new RegExp('^(' + numPart + ')\\s*[\\u2220<]\\s*(' + numPart + ')\\s*[°º]?$');
    const m = str.match(reAng);
    if (m) {
        const mod = parseFloat(m[1]);
        const fase = parseFloat(m[2]);
        if (Number.isFinite(mod) && Number.isFinite(fase)) {
            return { mod: Math.abs(mod), fase: mod < 0 ? fase + 180 : fase, isPolar: true };
        }
    }

    const num = parseFloat(str);
    if (Number.isFinite(num)) {
        return { mod: Math.abs(num), fase: num < 0 ? 180 : 0, isPolar: false };
    }
    return null;
}

/**
 * Classifica um resultado como 'V' (tensão) ou 'I' (corrente)
 * inspecionando Unidade e Local.
 *
 * @param {{Local:string, Unidade:string}} r
 * @returns {'V'|'I'}
 */
function classificarFasor(r) {
    const u = String(r.Unidade || '').trim();
    if (/^A\b|amp/i.test(u)) return 'I';
    if (/^V\b|volt/i.test(u)) return 'V';
    return /^i[_\W]/i.test(r.Local || '') ? 'I' : 'V';
}

/**
 * Desenha um único plot fasorial em SVG, normalizado pelo maior módulo do grupo.
 *
 * @param {Array<{mod:number, fase:number, local:string, unidade:string}>} fasores
 * @param {string} cor - cor base dos vetores (hex)
 * @param {string} titulo - título do plot
 * @returns {string} - HTML string do bloco SVG
 */
function drawPhasorPlot(fasores, cor, titulo) {
    if (!fasores.length) return '';

    const W = 460, H = 460;
    const cx = W / 2, cy = H / 2;
    const R = 180;
    const maxMod = Math.max(...fasores.map(f => f.mod), Number.EPSILON);
    const scale = R / maxMod;

    const markerId = `arrow-${cor.replace('#', '')}`;
    const parts = [];

    parts.push(`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="fasorial-svg" role="img" aria-label="${titulo}">`);
    parts.push(`<defs><marker id="${markerId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${cor}"/></marker></defs>`);

    [0.25, 0.5, 0.75, 1].forEach(frac => {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="${(R * frac).toFixed(2)}" fill="none" stroke="var(--fasor-grid)" stroke-dasharray="3 3" stroke-width="1"/>`);
    });

    for (let ang = 0; ang < 360; ang += 30) {
        const rad = ang * Math.PI / 180;
        const x2 = cx + R * Math.cos(rad);
        const y2 = cy - R * Math.sin(rad);
        parts.push(`<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="var(--fasor-grid)" stroke-dasharray="2 5" stroke-width="0.6"/>`);
    }

    parts.push(`<line x1="${cx - R - 28}" y1="${cy}" x2="${cx + R + 28}" y2="${cy}" stroke="var(--fasor-axis)" stroke-width="1.4"/>`);
    parts.push(`<line x1="${cx}" y1="${cy - R - 28}" x2="${cx}" y2="${cy + R + 28}" stroke="var(--fasor-axis)" stroke-width="1.4"/>`);

    parts.push(`<text x="${cx + R + 30}" y="${cy + 5}" font-size="14" font-style="italic" fill="var(--fasor-axis-label)">Re</text>`);
    parts.push(`<text x="${cx - 8}" y="${cy - R - 30}" font-size="14" font-style="italic" fill="var(--fasor-axis-label)" text-anchor="end">Im</text>`);
    parts.push(`<text x="${cx + R + 8}" y="${cy - 6}" font-size="10" fill="var(--fasor-axis-label)">${maxMod.toPrecision(3)}</text>`);
    parts.push(`<text x="${cx + (R / 2) + 4}" y="${cy - 6}" font-size="10" fill="var(--fasor-axis-label)">${(maxMod / 2).toPrecision(3)}</text>`);

    const tipLabels = [];
    fasores.forEach(f => {
        if (!Number.isFinite(f.mod) || !Number.isFinite(f.fase)) return;
        const rad = f.fase * Math.PI / 180;
        const x2 = cx + f.mod * scale * Math.cos(rad);
        const y2 = cy - f.mod * scale * Math.sin(rad);
        const key = `${f.tipo}|${f.local}`;
        parts.push(`<line class="fasor-vetor" data-fasor-key="${escapeXml(key)}" x1="${cx}" y1="${cy}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${cor}" stroke-width="2.6" marker-end="url(#${markerId})" stroke-linecap="round"/>`);

        const offset = 16;
        const lx = x2 + offset * Math.cos(rad);
        const ly = y2 - offset * Math.sin(rad);
        const anchor = Math.cos(rad) > 0.3 ? 'start' : (Math.cos(rad) < -0.3 ? 'end' : 'middle');
        tipLabels.push(`<text class="fasor-tip" data-fasor-key="${escapeXml(key)}" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" font-size="12" fill="${cor}" font-weight="700" text-anchor="${anchor}" dominant-baseline="middle" paint-order="stroke" stroke="var(--bg-card)" stroke-width="3">${escapeXml(f.local)}</text>`);
    });
    parts.push(tipLabels.join(''));

    parts.push(`<text x="${cx}" y="20" font-size="13" font-weight="700" text-anchor="middle" fill="${cor}">${titulo}</text>`);

    parts.push(`</svg>`);
    return parts.join('');
}

/**
 * Constrói o card de Diagrama Fasorial a partir dos Resultados da API.
 * Separa em até dois plots (tensões e correntes) com escalas independentes.
 *
 * @param {Array<{Local:string, ValorNumerico:string, Unidade:string}>} resultados
 * @param {HTMLElement} container
 * @returns {void}
 */
function renderFasorial(resultados, container) {
    if (!Array.isArray(resultados) || !resultados.length) return;

    const desloc = deslocFaseConvencao();

    /** @type {Array<{mod:number, fase:number, local:string, unidade:string, tipo:'V'|'I'}>} */
    const fasores = [];
    resultados.forEach(r => {
        const p = parsePolar(r.ValorNumerico);
        if (!p || !(p.mod > 0)) return;
        fasores.push({
            mod: p.mod,
            fase: p.fase + desloc,
            local: String(r.Local || ''),
            unidade: r.Unidade || '',
            tipo: classificarFasor(r)
        });
    });
    if (!fasores.length) return;

    const fV = fasores.filter(f => f.tipo === 'V');
    const fI = fasores.filter(f => f.tipo === 'I');

    const plotV = drawPhasorPlot(fV, '#e74c3c', 'Tensões nodais (V)');
    const plotI = drawPhasorPlot(fI, '#27ae60', 'Correntes de ramo (A)');

    const togglesSalvos = _carregarFasorToggles();

    const itemLegenda = (f, cor) => {
        const { mantissa, prefix } = formatMagnitudeEng(f.mod);
        const fase = formatFaseLimpa(f.fase);
        const key = `${f.tipo}|${f.local}`;
        const checked = togglesSalvos[key] !== false;
        return `<label class="fasor-legend-item" data-fasor-key="${escapeXml(key)}" data-fasor-tipo="${f.tipo}">
            <input type="checkbox" class="fasor-toggle" ${checked ? 'checked' : ''} aria-label="Mostrar/ocultar fasor ${escapeXml(f.local)}"/>
            <span class="fasor-legend-dot" style="background:${cor}"></span>
            <span class="fasor-legend-name">${escapeXml(f.local)}</span>
            <span class="fasor-legend-val">${mantissa} ∠ ${fase}° ${prefix}${escapeXml(f.unidade || '')}</span>
        </label>`;
    };

    const legendV = fV.map(f => itemLegenda(f, '#e74c3c')).join('');
    const legendI = fI.map(f => itemLegenda(f, '#27ae60')).join('');

    const escalaNote = (fV.length > 0 && fI.length > 0)
        ? `<p class="fasor-note">As escalas de tensão e corrente são normalizadas independentemente para preservar a leitura angular. Os módulos absolutos aparecem na legenda — clique nos itens para mostrar/esconder cada vetor.</p>`
        : `<p class="fasor-note">Os vetores estão normalizados pelo maior módulo do grupo. Clique nos itens da legenda para mostrar/esconder cada vetor.</p>`;

    const convNota = getConvencaoTemporal() === 'sen'
        ? `<p class="fasor-conv-aviso">Fases exibidas na convenção <code>sen(ωt + φ)</code> (escolhida nas Configurações AC).</p>`
        : '';

    const card = document.createElement('div');
    card.className = 'card card-fasorial';
    card.innerHTML = `
        <h3 class="section-title">5. Diagrama Fasorial</h3>
        ${convNota}
        ${escalaNote}
        <div class="onda-controles fasor-controles">
            <span class="onda-controles-label">Mostrar:</span>
            <button type="button" class="onda-controle-btn" data-fasor-acao="todas">Todos</button>
            <button type="button" class="onda-controle-btn" data-fasor-acao="so-v">Só Tensões</button>
            <button type="button" class="onda-controle-btn" data-fasor-acao="so-i">Só Correntes</button>
            <button type="button" class="onda-controle-btn" data-fasor-acao="nenhuma">Nenhum</button>
        </div>
        <div class="fasorial-grid${(fV.length && fI.length) ? ' fasorial-grid--dual' : ''}">
            ${fV.length ? `<div class="fasorial-cell"><div class="fasorial-svg-wrap">${plotV}</div><div class="fasorial-legend fasorial-legend--v">${legendV}</div></div>` : ''}
            ${fI.length ? `<div class="fasorial-cell"><div class="fasorial-svg-wrap">${plotI}</div><div class="fasorial-legend fasorial-legend--i">${legendI}</div></div>` : ''}
        </div>
    `;
    container.appendChild(card);
    _setupFasorTogglesInteratividade(card);
    // Aplica imediatamente o estado salvo (alguns vetores podem nascer escondidos)
    Object.entries(togglesSalvos).forEach(([k, v]) => {
        if (v === false) _toggleFasor(card, k, false, /*persistir*/ false);
    });
}

/* ============================================================
 * FASE 6 — Interatividade do Diagrama Fasorial
 * ============================================================ */

const _FASOR_TOGGLES_KEY = 'simulador-circuitos:fasor-toggles';

function _carregarFasorToggles() {
    try {
        const raw = localStorage.getItem(_FASOR_TOGGLES_KEY);
        if (!raw) return {};
        const obj = JSON.parse(raw);
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) { return {}; }
}

function _salvarFasorToggles(mapa) {
    try { localStorage.setItem(_FASOR_TOGGLES_KEY, JSON.stringify(mapa)); }
    catch (_) { /* perda silenciosa de preferência se quota cheia / privado */ }
}

/**
 * Aplica visibilidade (CSS class .fasor-hidden) ao vetor SVG e seu rótulo
 * em todas as ocorrências dentro do card. Opcionalmente persiste a escolha.
 *
 * @param {HTMLElement} card
 * @param {string} key — formato "V|local" ou "I|local"
 * @param {boolean} visivel
 * @param {boolean} [persistir=true]
 */
function _toggleFasor(card, key, visivel, persistir = true) {
    const sel = `[data-fasor-key="${CSS.escape(key)}"]`;
    card.querySelectorAll(sel).forEach(el => {
        if (el.tagName.toLowerCase() === 'label') {
            el.classList.toggle('is-off', !visivel);
        } else {
            el.classList.toggle('fasor-hidden', !visivel);
        }
    });
    if (persistir) {
        const mapa = _carregarFasorToggles();
        if (visivel) delete mapa[key]; else mapa[key] = false;
        _salvarFasorToggles(mapa);
    }
}

function _setupFasorTogglesInteratividade(card) {
    if (!card) return;
    card.querySelectorAll('label.fasor-legend-item').forEach(item => {
        const key = item.dataset.fasorKey;
        const cb = item.querySelector('input.fasor-toggle');
        if (!cb) return;
        if (!cb.checked) item.classList.add('is-off');
        cb.addEventListener('change', () => {
            _toggleFasor(card, key, cb.checked);
        });
    });
    card.querySelectorAll('button.onda-controle-btn[data-fasor-acao]').forEach(btn => {
        btn.addEventListener('click', () => {
            const acao = btn.dataset.fasorAcao;
            card.querySelectorAll('label.fasor-legend-item').forEach(item => {
                const tipo = item.dataset.fasorTipo;
                const cb = item.querySelector('input.fasor-toggle');
                if (!cb) return;
                let novo;
                if (acao === 'todas') novo = true;
                else if (acao === 'nenhuma') novo = false;
                else if (acao === 'so-v') novo = (tipo === 'V');
                else if (acao === 'so-i') novo = (tipo === 'I');
                if (cb.checked === novo) return;
                cb.checked = novo;
                _toggleFasor(card, item.dataset.fasorKey, novo);
            });
        });
    });
}

/**
 * Realiza o envio do circuito (netlist) para a API Wolfram Cloud e exibe os resultados processados na interface.
 * Exibe também indicadores de carregamento, trata erros e mostra resultados múltiplos (equações, superposição, malhas etc.).
 * @returns {Promise<void>}
 */
/**
 * Resolução simbólica do modo s: equações em TeX, modelo série de C/L,
 * expressões e, quando a inversa veio amostrada, o gráfico y(t).
 */
function renderResolucaoDominioS(dados, listaComp, container) {
    const eqs = Array.isArray(dados.Equacoes) ? dados.Equacoes : [];
    const tex = Array.isArray(dados.EquacoesTeX) && dados.EquacoesTeX.length === eqs.length
        ? dados.EquacoesTeX
        : null;
    container.innerHTML = renderCardEquacoesMNA(dados, listaComp, { modoS: true, equacoesExibir: tex });

    if (Array.isArray(dados.Substituicoes) && dados.Substituicoes.length) {
        const rows = dados.Substituicoes.map(s => {
            const modelo = (typeof modeloSerieS === 'function') ? modeloSerieS(s.Tipo) : null;
            const z = s.Impedancia || (modelo && modelo.impedancia) || '';
            const fs = s.FonteSerie || (modelo && modelo.fonteSerie) || '';
            return `<tr>
                <td><strong>${escapeXml(s.Componente)}</strong></td>
                <td>${escapeXml(s.Tipo || '')}</td>
                <td><code>${escapeXml(z)}</code></td>
                <td><code>${escapeXml(fs)}</code></td>
                <td>${escapeXml(s.CondicaoInicial ?? '')}</td>
            </tr>`;
        }).join('');
        container.insertAdjacentHTML('beforeend', `
            <div class="card card-sdominio">
                <h3 class="section-title">2. Modelo em s</h3>
                <p>O símbolo na placa e na lista continua C ou L. No sistema, o capacitor entra como <code>1/(sC)</code> em série com <code>v(0)/s</code>, e o indutor como <code>sL</code> em série com <code>−L·i(0)</code>.</p>
                <div class="s-passo-tabela-scroll"><table class="s-modelo-table">
                    <thead><tr><th>Comp.</th><th>Tipo</th><th>Impedância</th><th>Fonte série</th><th>Condição inicial</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table></div>
            </div>`);
    }

    if (typeof htmlCaracteristicaDominioS === 'function') {
        const carac = htmlCaracteristicaDominioS(dados.Caracteristica);
        if (carac) container.insertAdjacentHTML('beforeend', carac);
    }

    if (dados.Aviso) {
        container.insertAdjacentHTML('beforeend',
            `<div class="card card-aviso"><h3 class="section-title">Aviso</h3><p>${escapeXml(dados.Aviso)}</p></div>`);
    }

    if (typeof htmlPassosDominioS === 'function') {
        const passos = htmlPassosDominioS(dados.Passos);
        if (passos) {
            container.insertAdjacentHTML('beforeend', passos);
            if (typeof ligarPassosDominioS === 'function') ligarPassosDominioS(container);
        }
    }

    if (typeof htmlResultadosDominioS === 'function') {
        const bloco = htmlResultadosDominioS(dados);
        if (bloco) container.insertAdjacentHTML('beforeend', bloco);
        return;
    }

    if (!Array.isArray(dados.Resultados)) return;
    let html = `<div class="card card-resultados card-sdominio"><h3 class="section-title">3. Resultados em s</h3>`;
    let plots = '';
    dados.Resultados.forEach(r => {
        const texR = r.ExpressaoTeX || r.Expressao || '';
        html += `<div class="resultado-linha"><strong>${escapeXml(r.Local)}:</strong>`;
        html += texR
            ? `<div class="formula">\\[ ${escaparHtmlTex(texR)} \\]</div>`
            : `<div class="numeric-result">${escapeXml(r.ValorNumerico || '')}</div>`;
        html += `</div>`;
        if (r.Tempo && (r.Tempo.ExpressaoTeX || r.Tempo.Expressao)) {
            const texT = r.Tempo.ExpressaoTeX || r.Tempo.Expressao;
            html += `<div class="resultado-linha"><span>y(t)</span><div class="formula">\\[ ${escaparHtmlTex(texT)} \\]</div></div>`;
        }
        if (r.Tempo && typeof svgAmostrasTemporais === 'function') {
            const svg = svgAmostrasTemporais(r.Tempo.Amostras, {
                titulo: r.Local || '',
                unidade: r.Unidade || ''
            });
            if (svg) plots += `<div class="s-tempo-item">${svg}</div>`;
        }
    });
    html += `</div>`;
    if (plots) {
        html += `<div class="card card-sdominio"><h3 class="section-title">4. Resposta no tempo</h3><div class="s-tempo-grid">${plots}</div></div>`;
    }
    container.insertAdjacentHTML('beforeend', html);
}

function avisoApiSemDominioS() {
    return `<div class="card card-aviso">
        <h3 class="section-title">A nuvem ainda responde em DC</h3>
        <p>O circuito passou na validação do modo s, mas o objeto <code>simulador-circuitos-api-v2</code> não devolveu expressões em s. Os números de uma análise DC (capacitor aberto, indutor em curto) não são o resultado de Laplace, então eles não aparecem aqui.</p>
        <p>Importe <code>wolfram/simulador-circuitos-api-v2.nb</code>, avalie a célula de definições e, em seguida, a célula CloudDeploy do mesmo objeto.</p>
    </div>`;
}

/**
 * Explicação em linguagem de circuito para mensagens genéricas da API.
 * @param {string} msg
 * @returns {string}
 */
function dicaErroServidor(msg) {
    const m = String(msg || '');
    if (/Sistema singular/i.test(m)) {
        return 'O circuito não tem solução única. Causas comuns: fontes de tensão em paralelo ou em laço com valores incompatíveis, fonte de tensão em curto, fonte de corrente com um terminal sem caminho de volta (em série com nada) ou duas fontes de corrente em série com valores diferentes.';
    }
    if (/Falha na resolução da matriz/i.test(m)) {
        return 'O sistema de equações não pôde ser resolvido. Verifique se há resistor de 0 Ω em paralelo com uma fonte de tensão, fontes de tensão iguais em paralelo ou parte do circuito sem referência ao GND.';
    }
    if (/Falha nas equações dos componentes/i.test(m)) {
        return 'Algum componente gerou uma equação inválida. Verifique valores iguais a zero: em AC e no modo s, capacitor de 0 F; em AC, frequência 0 Hz com capacitor.';
    }
    if (/Falha interna ao montar a resposta/i.test(m)) {
        return 'A resposta não pôde ser montada. Confira se todos os nós estão preenchidos com números inteiros a partir de 0.';
    }
    return '';
}

async function calcular() {
    const divRes = document.getElementById('resultado');
    const load = document.getElementById('loading');

    if (typeof ativarTab === 'function') ativarTab('resultados');

    // Validação antes de enviar
    const validacao = validarAntesEnvio();
    if (!validacao.valido) {
        divRes.innerHTML = `<div class="card card-erro">
            <h3 class="section-title">Erros de Validação</h3>
            <p><strong>Corrija os seguintes erros antes de calcular:</strong></p>
            <ul style="margin:10px 0; padding-left:20px;">
                ${validacao.erros.map(erro => `<li>${escapeXml(erro)}</li>`).join('')}
            </ul>
        </div>`;
        return;
    }

    const netlistObj = gerarJSON();
    const listaComp = netlistObj.Netlist;

    if (!listaComp || listaComp.length === 0) {
        divRes.innerHTML = `<div class="card card-aviso">
            <h3 class="section-title">Circuito Vazio</h3>
            <p>Adicione pelo menos um componente à área de trabalho antes de analisar.</p>
        </div>`;
        return;
    }
    
    const temComponentesReativos = listaComp.some(comp => comp.Tipo === 'Capacitor' || comp.Tipo === 'Inductor');
    _ativarLoading(load);

    const formData = new FormData();
    formData.append("netlist", JSON.stringify(netlistObj));

    try {
        const resp = await fetch(API_URL, { method: "POST", body: formData });
        const texto = await resp.text();
        let dados;
        try {
            dados = JSON.parse(texto);
        } catch (_) {
            // A nuvem devolve HTML (manutenção, limite ou falha) em vez de JSON.
            _desativarLoading(load);
            const manutencao = resp.status === 503 || /Scheduled Upgrade|maintenance/i.test(texto);
            divRes.innerHTML = `<div class="card card-erro"><h3 class="section-title">Servidor indisponível</h3><p>${
                manutencao
                    ? 'A nuvem Wolfram está em manutenção ou indisponível agora. Tente de novo em alguns minutos.'
                    : `O servidor respondeu de forma inesperada (HTTP ${resp.status}). Tente de novo em alguns minutos.`
            }</p></div>`;
            return;
        }
        if (!resp.ok && !(dados && dados.Erro)) {
            _desativarLoading(load);
            divRes.innerHTML = `<div class="card card-erro"><h3 class="section-title">Servidor indisponível</h3><p>O servidor respondeu com erro HTTP ${resp.status}. Tente de novo em alguns minutos.</p></div>`;
            return;
        }
        _desativarLoading(load);
        divRes.innerHTML = "";

        if (dados.Erro) {
            const dica = dicaErroServidor(dados.Erro);
            divRes.innerHTML = `<div class="card card-erro"><h3 class="section-title">Erro do servidor</h3><p>${escapeXml(dados.Erro)}</p>${dica ? `<p>${escapeXml(dica)}</p>` : ''}</div>`;
            return;
        }

        if (getModoSimulacao() === 'S') {
            if (typeof respostaEhDominioS !== 'function' || !respostaEhDominioS(dados)) {
                divRes.innerHTML = avisoApiSemDominioS();
                return;
            }
            renderResolucaoDominioS(dados, listaComp, divRes);
            renderMathJaxSafe();
            return;
        }

        if (dados.Equacoes) {
            const modoAc = getModoSimulacao() === 'AC';
            const topPassivos = getTopologiaAtual().some(c => c.tipo === 'Capacitor' || c.tipo === 'Inductor');
            divRes.innerHTML += renderCardEquacoesMNA(dados, listaComp, { modoAc, topPassivos });
        }

        // FASE 4 (A): Painel de impedâncias entre MNA e Superposição.
        // Só emite algo se houver componentes passivos no circuito.
        renderPainelImpedancias(divRes);

        // Superposição: a API pode omitir a chave, enviar null ou [] — ainda assim mostramos o bloco 2 com passos ou avisos locais.
        if (Array.isArray(dados.Superposicao) && dados.Superposicao.length > 0) {
            let html = `<div class="card card-superposicao"><h3 class="section-title">3. Superposição</h3><div class="super-container">`;
            const deslocSuper = deslocFaseConvencao();
            dados.Superposicao.forEach(passo => {
                html += `<div class="super-card"><div class="didactic-text">Fonte Ativa: <strong>${escapeXml(passo.FonteAtiva)}</strong></div>`;
                passo.ResultadosParciais.forEach((res, idx) => {
                     let no = dados.NosLista[idx];
                     const f = formatarResultadoEng(res, 'V', deslocSuper);
                     html += `<div class="formula" style="font-size:1em;">\` v_${escapeXml(no)} = ${escapeXml(f.valor)} " ${escapeXml(f.unidade)}" \`</div>`;
                });
                html += `</div>`;
            });
            divRes.innerHTML += html + `</div></div>`;
        } else {
            const qtdFontes = listaComp.filter(c => c.Tipo === 'VoltageSource' || c.Tipo === 'CurrentSource').length;
            const temFontesDependentes = listaComp.some(c =>
                c.Tipo === 'VCVS' || c.Tipo === 'VCCS' || c.Tipo === 'CCVS' || c.Tipo === 'CCCS'
            );

            const avisoSuper = (msg) => `<div class="card card-superposicao"><h3 class="section-title">3. Superposição</h3><div class="aviso-superposicao"><p style="margin:0;"><em>${msg}</em></p></div></div>`;

            if (qtdFontes <= 1 && !temComponentesReativos) {
                divRes.innerHTML += avisoSuper('A Superposição não é aplicável pois o circuito possui apenas uma fonte independente.');
            } else if (temComponentesReativos || temFontesDependentes) {
                const msgSuperposicao = temComponentesReativos
                    ? 'A Superposição passo-a-passo foi ocultada pois o circuito contém Fontes Dependentes ou Componentes Reativos (L/C).'
                    : 'A Superposição passo-a-passo foi ocultada pois o circuito contém Fontes Dependentes.';
                divRes.innerHTML += avisoSuper(msgSuperposicao);
            } else {
                divRes.innerHTML += avisoSuper('Os dados de superposição passo-a-passo não vieram na resposta do servidor (lista vazia ou campo ausente), embora o circuito tenha várias fontes independentes.');
            }
        }

        if (dados.Resultados) {
            const desloc = deslocFaseConvencao();
            let html = `<div class="card card-resultados"><h3 class="section-title">4. Resultados Finais</h3>`;
            dados.Resultados.forEach(r => {
                const f = formatarResultadoEng(r.ValorNumerico, r.Unidade, desloc);
                const tip = _gerarTooltipUnidadesAlternativas(r.ValorNumerico, r.Unidade, desloc);
                const tipAttr = tip ? ` title="${escapeAttr(tip)}"` : '';
                html += `<div class="resultado-linha"><strong>${escapeXml(r.Local)}:</strong><div class="numeric-result"${tipAttr}>= ${escapeXml(f.valor)} ${escapeXml(f.unidade)}</div></div>`;
            });
            divRes.innerHTML += html + `</div>`;
        }

        if (getModoSimulacao() === 'AC' && Array.isArray(dados.Resultados)) {
            renderFasorial(dados.Resultados, divRes);
            renderOndasTemporais(dados.Resultados, divRes);
        }

        if (dados.Malhas) {
            let html = `<div class="card card-malhas"><h3 class="section-title">7. Análise de Malhas</h3>`;
            if (dados.Malhas.length === 0) {
                 html += `<p style="color:#999;">Topologia simples ou linear (sem laços fundamentais detectados).</p>`;
            } else {
                dados.Malhas.forEach((malha, idx) => {
                    html += `<div style="background:#f9f9f9; padding:10px; margin-bottom:10px; border-radius:5px;"><strong>Malha ${idx + 1}:</strong> <span style="font-size:0.9em">${escapeXml(malha.Descricao)}</span><div class="formula">\` \\sum V = ${escapeXml(malha.Equacao)} \`</div></div>`;
                });
            }
            divRes.innerHTML += html + `</div>`;
        }
        renderMathJaxSafe();
    } catch (e) {
        _desativarLoading(load);
        divRes.innerHTML = `<div class="card card-erro"><h3 class="section-title">Erro</h3><p>${escapeXml(e.message)}</p></div>`;
    }
}

/* ============================================================
 * FASE 6 — Spinner de loading com cronômetro
 * ============================================================ */

let _loadingTimerId = null;
let _loadingT0 = 0;

function _ativarLoading(load) {
    if (!load) return;
    load.classList.add('is-active');
    load.style.display = '';
    _loadingT0 = performance.now();
    const tempo = load.querySelector('#loadingTempo');
    if (tempo) tempo.textContent = '0,0 s';
    if (_loadingTimerId) cancelAnimationFrame(_loadingTimerId);
    const tick = () => {
        const elapsed = (performance.now() - _loadingT0) / 1000;
        if (tempo) tempo.textContent = `${elapsed.toFixed(1).replace('.', ',')} s`;
        _loadingTimerId = requestAnimationFrame(tick);
    };
    _loadingTimerId = requestAnimationFrame(tick);
}

function _desativarLoading(load) {
    if (_loadingTimerId) {
        cancelAnimationFrame(_loadingTimerId);
        _loadingTimerId = null;
    }
    if (!load) return;
    load.classList.remove('is-active');
    load.style.display = 'none';
}

/**
 * Dispara typeset do MathJax de forma defensiva.
 *
 * Motivação: o MathJax 3 carrega o componente AsciiMath de forma assíncrona
 * via CDN. Em hard-refresh + cache busting recente, o objeto global MathJax
 * existe (com a config inicial) mas .typeset / .typesetPromise ainda são
 * undefined até que o startup termine. A chamada direta a MathJax.typeset()
 * crashava com "MathJax.typeset is not a function".
 *
 * Estratégia (em ordem de preferência):
 *  1) Se typesetPromise está disponível, usá-lo (renderização assíncrona).
 *  2) Se typeset (síncrono) está disponível, usá-lo direto.
 *  3) Se startup.promise existe, agendar o typeset para depois do ready.
 *  4) Como último recurso, fazer polling curto (até 2s).
 *
 * Em qualquer caminho, falhas internas do MathJax NÃO interrompem o fluxo —
 * só geram warning no console (a UI já mostrou os números brutos).
 */
function renderMathJaxSafe() {
    const mj = (typeof window !== 'undefined') ? window.MathJax : null;
    if (!mj) return;

    const depois = () => {
        if (typeof recolherPassosDepoisDoTypeset === 'function') recolherPassosDepoisDoTypeset();
    };
    if (typeof mj.typesetPromise === 'function') {
        mj.typesetPromise().then(depois).catch(err => console.warn('MathJax typesetPromise:', err));
        return;
    }
    if (typeof mj.typeset === 'function') {
        try { mj.typeset(); depois(); } catch (err) { console.warn('MathJax typeset:', err); }
        return;
    }
    if (mj.startup && mj.startup.promise && typeof mj.startup.promise.then === 'function') {
        mj.startup.promise
            .then(() => {
                const m = window.MathJax;
                if (m && typeof m.typesetPromise === 'function') return m.typesetPromise();
                if (m && typeof m.typeset === 'function') return m.typeset();
            })
            .then(depois)
            .catch(err => console.warn('MathJax startup:', err));
        return;
    }
    let tentativas = 0;
    const id = setInterval(() => {
        const m = window.MathJax;
        if (m && (typeof m.typesetPromise === 'function' || typeof m.typeset === 'function')) {
            clearInterval(id);
            try {
                if (typeof m.typesetPromise === 'function') m.typesetPromise().then(depois);
                else { m.typeset(); depois(); }
            } catch (err) { console.warn('MathJax (poll):', err); }
        } else if (++tentativas > 20) {
            clearInterval(id);
        }
    }, 100);
}

/* ============================================================
 * FASE 3.B — Esquemático ao vivo (SVG nativo, símbolos IEEE)
 * Consome o estado atual do DOM via getTopologiaAtual().
 * Não altera gerarJSON nem o contrato com a API.
 * ============================================================ */

const ESQ = {
    LANE_W: 90,
    SERIES_ROW_H: 55,
    SERIES_BASE_OFFSET: 50,
    BODY: 50,
    MARGIN_X: 80,
    SPACING_MIN: 200,
    NODE_R: 14,
    SHUNT_HEIGHT: 220
};

function escapeXml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Lê o DOM e devolve a topologia atual do circuito (sem validação).
 * Ignora itens com nós inválidos. Usado pelo preview ao vivo.
 *
 * @returns {Array<{tipo:string, nome:string, nA:number, nB:number, nC:?number, nD:?number, valor:string, alvo:?string}>}
 */
function getTopologiaAtual() {
    const itens = document.querySelectorAll('.comp-item');
    const lista = [];
    const modo = getModoSimulacao();
    const modoAc = modo === 'AC';
    itens.forEach(item => {
        if (item.dataset.removing === '1') return;
        const tipo = item.dataset.tipo;
        const nomeEl = item.querySelector('.nome-comp');
        const nome = nomeEl ? (nomeEl.value || '?').trim() : '?';
        const nA = parseInt((item.querySelector('.no-a')?.value ?? '').trim(), 10);
        const nB = parseInt((item.querySelector('.no-b')?.value ?? '').trim(), 10);
        if (!Number.isFinite(nA) || !Number.isFinite(nB)) return;
        // FASE 5.2: trafo continua aparecendo no esquemático mesmo se o
        // primário ou o secundário estiverem temporariamente com curto;
        // o validarTopologia já sinaliza o erro com tooltip.
        if (tipo !== 'Transformer' && nA === nB) return;
        let nC = null, nD = null;
        if (tipo === 'VCVS' || tipo === 'VCCS' || tipo === 'Transformer') {
            const ncv = parseInt((item.querySelector('.no-c')?.value ?? '').trim(), 10);
            const ndv = parseInt((item.querySelector('.no-d')?.value ?? '').trim(), 10);
            if (Number.isFinite(ncv) && Number.isFinite(ndv)) { nC = ncv; nD = ndv; }
        }
        const fonteIndep = tipo === 'VoltageSource' || tipo === 'CurrentSource';
        let valor = '';
        if (fonteIndep) {
            const dc = item.querySelector('.val-input-dc');
            const mod = item.querySelector('.val-input-mod');
            const fas = item.querySelector('.val-input-fase');
            if (modoAc) {
                const m = (mod?.value || '').trim();
                const f = (fas?.value || '0').trim();
                valor = m ? (f && f !== '0' ? `${m}∠${f}°` : m) : '';
            } else if (modo === 'S') {
                const amp = (item.querySelector('.val-input-amp')?.value || '').trim();
                const tipoL = item.querySelector('.val-input-laplace')?.value || 'degrau';
                const alpha = (item.querySelector('.val-input-alpha')?.value || '').trim();
                const forma = tipoL === 'impulso' ? 'δ(t)'
                    : tipoL === 'exponencial' ? `e^{−${alpha || 'α'}t}`
                    : 'u(t)';
                valor = amp ? `${amp} ${forma}` : forma;
            } else {
                valor = (dc?.value || '').trim();
            }
        } else {
            valor = (item.querySelector('.val-input')?.value || '').trim();
        }
        const alvoEl = item.querySelector('.alvo-comp');
        const alvo = alvoEl ? alvoEl.value.trim() : null;
        lista.push({ tipo, nome, nA, nB, nC, nD, valor, alvo });
    });
    return lista;
}

/**
 * Classifica componentes em shunts (um terminal no GND) e series (entre dois nós não-GND).
 * @param {Array} topologia
 */
function analyzeTopology(topologia) {
    // FASE 5.2: trafos têm 4 nós — não entram em shunt/série; são desenhados
    // inline no SVG principal (com fallback em painel para topologias atípicas).
    const trafos = topologia.filter(c => c.tipo === 'Transformer');
    const semTrafos = topologia.filter(c => c.tipo !== 'Transformer');

    const nodesSet = new Set();
    semTrafos.forEach(c => {
        nodesSet.add(c.nA); nodesSet.add(c.nB);
        if (c.nC != null) nodesSet.add(c.nC);
        if (c.nD != null) nodesSet.add(c.nD);
    });
    trafos.forEach(c => {
        nodesSet.add(c.nA); nodesSet.add(c.nB);
        if (c.nC != null) { nodesSet.add(c.nC); nodesSet.add(c.nD); }
    });
    const nonGroundNodes = [...nodesSet].filter(n => n !== 0).sort((a, b) => a - b);

    const shunts = [];
    const series = [];

    semTrafos.forEach(c => {
        const aIsGnd = c.nA === 0;
        const bIsGnd = c.nB === 0;
        if (aIsGnd && bIsGnd) return;
        if (aIsGnd || bIsGnd) {
            shunts.push({
                ...c,
                nodeUp: aIsGnd ? c.nB : c.nA,
                positiveOnTop: !aIsGnd
            });
        } else {
            series.push({
                ...c,
                left: Math.min(c.nA, c.nB),
                right: Math.max(c.nA, c.nB),
                positiveOnLeft: c.nA < c.nB
            });
        }
    });

    return { nonGroundNodes, shunts, series, trafos };
}

function assignSeriesRows(series) {
    series.sort((a, b) => a.left - b.left || a.right - b.right);
    series.forEach(s => { s._row = 0; });
    for (let i = 0; i < series.length; i++) {
        const s = series[i];
        let row = 0;
        while (series.some((o, idx) => idx < i && o._row === row && !(o.right <= s.left || o.left >= s.right))) {
            row++;
        }
        s._row = row;
    }
}

/**
 * Consolida componentes série em "chains": cada chain é uma sequência de
 * componentes que atravessam nós internos (grau 2 no subgrafo sem terra,
 * sem shunts). Esses nós internos são considerados invisíveis no
 * esquemático — viram apenas continuação de fio entre componentes em série.
 *
 * Os dois nós das extremidades de uma chain são sempre "visíveis"
 * (não-internos). Para uma chain de 1 componente, o resultado é
 * equivalente ao componente série isolado, mantendo compatibilidade.
 *
 * @param {Array} series - Componentes série brutos (saída de analyzeTopology).
 * @param {Array} shunts - Componentes a terra (saída de analyzeTopology).
 * @param {number[]} nonGroundNodes - Lista de nós não-terra.
 * @returns {{ visibleNodes: number[], hiddenNodes: number[], chains: Array }}
 */
function consolidateSeries(series, shunts, nonGroundNodes) {
    const degSeries = {};
    series.forEach(c => {
        degSeries[c.nA] = (degSeries[c.nA] || 0) + 1;
        degSeries[c.nB] = (degSeries[c.nB] || 0) + 1;
    });
    const hasShunt = new Set();
    shunts.forEach(s => hasShunt.add(s.nodeUp));

    const isInternal = (n) => degSeries[n] === 2 && !hasShunt.has(n) && n !== 0;

    const adj = new Map();
    series.forEach(c => {
        if (!adj.has(c.nA)) adj.set(c.nA, []);
        if (!adj.has(c.nB)) adj.set(c.nB, []);
        adj.get(c.nA).push({ comp: c, otherEnd: c.nB });
        adj.get(c.nB).push({ comp: c, otherEnd: c.nA });
    });

    const used = new Set();

    function walkChain(startNode, firstComp) {
        const list = [];
        let cur = startNode;
        let lastComp = firstComp;
        const seenNodes = new Set();
        while (isInternal(cur) && !seenNodes.has(cur)) {
            seenNodes.add(cur);
            const candidates = adj.get(cur) || [];
            const next = candidates.find(x => x.comp !== lastComp && !used.has(x.comp));
            if (!next) break;
            used.add(next.comp);
            const incoming = (next.comp.nA === cur) ? 'A' : 'B';
            list.push({ comp: next.comp, incomingTerminal: incoming });
            cur = next.otherEnd;
            lastComp = next.comp;
        }
        return { list, endNode: cur };
    }

    const chains = [];
    for (const c of series) {
        if (used.has(c)) continue;
        used.add(c);

        const rightWalk = walkChain(c.nB, c);
        const leftWalk = walkChain(c.nA, c);

        const comps = [];
        [...leftWalk.list].reverse().forEach(w => {
            comps.push({
                comp: w.comp,
                leftTerminal: w.incomingTerminal === 'A' ? 'B' : 'A',
                rightTerminal: w.incomingTerminal
            });
        });
        comps.push({ comp: c, leftTerminal: 'A', rightTerminal: 'B' });
        rightWalk.list.forEach(w => {
            comps.push({
                comp: w.comp,
                leftTerminal: w.incomingTerminal,
                rightTerminal: w.incomingTerminal === 'A' ? 'B' : 'A'
            });
        });

        let leftNode = leftWalk.endNode;
        let rightNode = rightWalk.endNode;
        if (leftNode > rightNode) {
            comps.reverse();
            comps.forEach(x => {
                const t = x.leftTerminal;
                x.leftTerminal = x.rightTerminal;
                x.rightTerminal = t;
            });
            const t = leftNode; leftNode = rightNode; rightNode = t;
        }

        chains.push({
            leftNode,
            rightNode,
            components: comps,
            left: Math.min(leftNode, rightNode),
            right: Math.max(leftNode, rightNode),
            _row: 0
        });
    }

    const visibleNodes = nonGroundNodes.filter(n => !isInternal(n));
    const hiddenNodes = nonGroundNodes.filter(n => isInternal(n));
    return { visibleNodes, hiddenNodes, chains };
}

function assignShuntLanes(shunts) {
    const byNode = new Map();
    shunts.forEach(s => {
        if (!byNode.has(s.nodeUp)) byNode.set(s.nodeUp, []);
        byNode.get(s.nodeUp).push(s);
    });
    byNode.forEach(group => {
        const n = group.length;
        group.forEach((s, i) => { s._lane = i - (n - 1) / 2; });
    });
}

function nodePositions(nonGroundNodes, shunts, chains) {
    const counts = new Map(nonGroundNodes.map(n => [n, 0]));
    shunts.forEach(s => counts.set(s.nodeUp, (counts.get(s.nodeUp) || 0) + 1));

    const chainKey = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
    const chainMinW = new Map();
    (chains || []).forEach(ch => {
        const K = ch.components.length;
        if (K <= 1) return;
        const needed = K * ESQ.BODY + (K + 1) * 28;
        const key = chainKey(ch.leftNode, ch.rightNode);
        chainMinW.set(key, Math.max(chainMinW.get(key) || 0, needed));
    });

    const pos = new Map();
    let xCursor = ESQ.MARGIN_X;

    nonGroundNodes.forEach((n, i) => {
        const curSh = counts.get(n) || 0;
        const curLeftLanes = Math.ceil(Math.max(0, curSh - 1) / 2);
        if (i === 0) {
            xCursor += curLeftLanes * ESQ.LANE_W;
        } else {
            const prev = nonGroundNodes[i - 1];
            const prevSh = counts.get(prev) || 0;
            const prevRightLanes = Math.ceil(Math.max(0, prevSh - 1) / 2);
            const baseSpacing = Math.max(ESQ.SPACING_MIN, (prevRightLanes + curLeftLanes) * ESQ.LANE_W + 60);
            const chainW = chainMinW.get(chainKey(prev, n)) || 0;
            const spacing = Math.max(baseSpacing, chainW);
            xCursor += spacing;
        }
        pos.set(n, xCursor);
    });

    const lastN = nonGroundNodes[nonGroundNodes.length - 1];
    const lastSh = counts.get(lastN) || 0;
    const lastRightLanes = Math.ceil(Math.max(0, lastSh - 1) / 2);
    let totalW = xCursor + lastRightLanes * ESQ.LANE_W + ESQ.MARGIN_X;
    totalW = Math.max(totalW, 600);

    if (nonGroundNodes.length === 1) {
        pos.set(nonGroundNodes[0], totalW / 2);
    }

    return { pos, totalW };
}

/** Nós na malha principal (série entre fontes/cargas), excluindo ramos só de trafo. */
function esqBackboneNodes(chains, series) {
    const bb = new Set();
    series.forEach(c => { bb.add(c.nA); bb.add(c.nB); });
    (chains || []).forEach(ch => { bb.add(ch.leftNode); bb.add(ch.rightNode); });
    return bb;
}

/**
 * Nós que são extremo de enrolamento de trafo mas não estão na malha principal
 * (ex.: nó 5 entre Pri− do T1 e R3→GND).
 */
function esqTrafoSatellites(trafos, series, backbone) {
    const sat = new Set();
    (trafos || []).forEach(t => {
        [[t.nA, t.nB], [t.nC, t.nD]].forEach(([a, b]) => {
            if (a === 0 || b === 0) return;
            const aSeries = series.some(c => c.nA === a || c.nB === a);
            const bSeries = series.some(c => c.nA === b || c.nB === b);
            if (backbone.has(a) && !backbone.has(b) && !bSeries) sat.add(b);
            if (backbone.has(b) && !backbone.has(a) && !aSeries) sat.add(a);
        });
    });
    return sat;
}

/** Shunts em nó satélite de trafo — desenhados no ramo de retorno do enrolamento. */
function esqTrafoReturnBranches(trafos, series, shunts, backbone, satellites) {
    const returns = new Map();
    satellites.forEach(n => {
        if (series.some(c => c.nA === n || c.nB === n)) return;
        const shuntsAt = shunts.filter(s => s.nodeUp === n);
        if (!shuntsAt.length) return;
        let partner = null;
        (trafos || []).forEach(t => {
            [[t.nA, t.nB], [t.nC, t.nD]].forEach(([a, b]) => {
                if (a === n && b !== 0) partner = b;
                if (b === n && a !== 0) partner = a;
            });
        });
        if (partner != null && backbone.has(partner)) {
            returns.set(n, { partner, shunts: shuntsAt });
        }
    });
    return returns;
}

function esqAlignSatellites(trafos, backbone, nodeX, satellites) {
    satellites.forEach(n => {
        (trafos || []).forEach(t => {
            [[t.nA, t.nB], [t.nC, t.nD]].forEach(([a, b]) => {
                if (a === n && b !== 0 && backbone.has(b) && nodeX.has(b)) nodeX.set(n, nodeX.get(b));
                if (b === n && a !== 0 && backbone.has(a) && nodeX.has(a)) nodeX.set(n, nodeX.get(a));
            });
        });
    });
}

function esqTrafoBusRef(nA, nB, backbone, nodeX) {
    if (nA !== 0 && backbone.has(nA) && nodeX.has(nA)) return nodeX.get(nA);
    if (nB !== 0 && backbone.has(nB) && nodeX.has(nB)) return nodeX.get(nB);
    if (nA !== 0 && nodeX.has(nA)) return nodeX.get(nA);
    if (nB !== 0 && nodeX.has(nB)) return nodeX.get(nB);
    return null;
}

function svgTrafoReturnBranch(xCoil, yBot, GND_Y, shunts) {
    const parts = [];
    const halfBody = ESQ.BODY / 2;
    const gndMargin = 8;
    const zoneTop = yBot;
    const zoneBot = GND_Y - gndMargin;
    const n = Math.max(1, shunts.length);
    const slotH = Math.max(ESQ.BODY + 12, (zoneBot - zoneTop) / n);

    let yPrev = zoneTop;
    shunts.forEach((s, i) => {
        const midY = zoneTop + slotH * (i + 0.5);
        const compTop = midY - halfBody;
        const compBot = midY + halfBody;
        parts.push(`<line class="trafo-stub" x1="${xCoil}" y1="${yPrev}" x2="${xCoil}" y2="${compTop}" stroke="var(--esq-wire)" stroke-width="2"/>`);
        s._positiveOnA = s.positiveOnTop;
        s._fromAtoB = s.positiveOnTop;
        parts.push(drawSimbolo(s, xCoil, midY, 'V'));
        yPrev = compBot;
    });
    parts.push(`<line class="trafo-stub" x1="${xCoil}" y1="${yPrev}" x2="${xCoil}" y2="${GND_Y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
    return parts.join('');
}

/* ---------- Símbolos IEEE ---------- */

function textosSym(cx, cy, orient, label, valor, unit) {
    const off = 14;
    if (orient === 'H') {
        return `
            <text x="${cx}" y="${cy - off}" text-anchor="middle" dominant-baseline="auto" class="esq-label--name">${escapeXml(label)}</text>
            ${valor ? `<text x="${cx}" y="${cy + off + 4}" text-anchor="middle" dominant-baseline="hanging" class="esq-label--val">${escapeXml(valor)}${unit}</text>` : ''}
        `;
    }
    return `
        <text x="${cx + off}" y="${cy - 6}" text-anchor="start" dominant-baseline="auto" class="esq-label--name">${escapeXml(label)}</text>
        ${valor ? `<text x="${cx + off}" y="${cy + 8}" text-anchor="start" dominant-baseline="hanging" class="esq-label--val">${escapeXml(valor)}${unit}</text>` : ''}
    `;
}

function textosSymCircle(cx, cy, r, orient, label, valor, unit) {
    const off = r + 6;
    if (orient === 'H') {
        return `
            <text x="${cx}" y="${cy - off}" text-anchor="middle" dominant-baseline="auto" class="esq-label--name">${escapeXml(label)}</text>
            ${valor ? `<text x="${cx}" y="${cy + off}" text-anchor="middle" dominant-baseline="hanging" class="esq-label--val">${escapeXml(valor)}${unit}</text>` : ''}
        `;
    }
    return `
        <text x="${cx + off}" y="${cy - 6}" text-anchor="start" dominant-baseline="auto" class="esq-label--name">${escapeXml(label)}</text>
        ${valor ? `<text x="${cx + off}" y="${cy + 8}" text-anchor="start" dominant-baseline="hanging" class="esq-label--val">${escapeXml(valor)}${unit}</text>` : ''}
    `;
}

function symResistor(cx, cy, orient, label, valor) {
    const len = ESQ.BODY;
    const half = len / 2;
    const peaks = 6;
    const amp = 6;
    const segs = peaks + 1;
    const step = len / segs;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
        const t = -half + i * step;
        const offset = (i === 0 || i === segs) ? 0 : ((i % 2 === 1) ? -amp : amp);
        if (orient === 'H') pts.push([cx + t, cy + offset]);
        else pts.push([cx + offset, cy + t]);
    }
    const d = pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
    return `<g class="esq-sym">
        <path d="${d}" fill="none" stroke="var(--esq-stroke)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${textosSym(cx, cy, orient, label, valor, 'Ω')}
    </g>`;
}

function symCapacitor(cx, cy, orient, label, valor) {
    const half = ESQ.BODY / 2;
    const gap = 4;
    const plateLen = 18;
    if (orient === 'H') {
        return `<g class="esq-sym">
            <line x1="${cx - half}" y1="${cy}" x2="${cx - gap}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>
            <line x1="${cx + gap}" y1="${cy}" x2="${cx + half}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>
            <line x1="${cx - gap}" y1="${cy - plateLen / 2}" x2="${cx - gap}" y2="${cy + plateLen / 2}" stroke="var(--esq-stroke)" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="${cx + gap}" y1="${cy - plateLen / 2}" x2="${cx + gap}" y2="${cy + plateLen / 2}" stroke="var(--esq-stroke)" stroke-width="2.5" stroke-linecap="round"/>
            ${textosSym(cx, cy, orient, label, valor, 'F')}
        </g>`;
    }
    return `<g class="esq-sym">
        <line x1="${cx}" y1="${cy - half}" x2="${cx}" y2="${cy - gap}" stroke="var(--esq-wire)" stroke-width="2"/>
        <line x1="${cx}" y1="${cy + gap}" x2="${cx}" y2="${cy + half}" stroke="var(--esq-wire)" stroke-width="2"/>
        <line x1="${cx - plateLen / 2}" y1="${cy - gap}" x2="${cx + plateLen / 2}" y2="${cy - gap}" stroke="var(--esq-stroke)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="${cx - plateLen / 2}" y1="${cy + gap}" x2="${cx + plateLen / 2}" y2="${cy + gap}" stroke="var(--esq-stroke)" stroke-width="2.5" stroke-linecap="round"/>
        ${textosSym(cx, cy, orient, label, valor, 'F')}
    </g>`;
}

function symInductor(cx, cy, orient, label, valor) {
    const half = ESQ.BODY / 2;
    const arcs = 4;
    const arcW = ESQ.BODY / arcs;
    const r = arcW / 2;
    let d;
    if (orient === 'H') {
        d = `M ${cx - half} ${cy}`;
        for (let i = 0; i < arcs; i++) d += ` a ${r},${r} 0 0,1 ${arcW},0`;
    } else {
        d = `M ${cx} ${cy - half}`;
        for (let i = 0; i < arcs; i++) d += ` a ${r},${r} 0 0,0 0,${arcW}`;
    }
    return `<g class="esq-sym">
        <path d="${d}" fill="none" stroke="var(--esq-stroke)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${textosSym(cx, cy, orient, label, valor, 'H')}
    </g>`;
}

function symVoltageSource(cx, cy, orient, label, valor, positiveOnA) {
    const r = 18;
    const half = ESQ.BODY / 2;
    let plus, minus;
    if (orient === 'H') {
        plus = positiveOnA ? [cx - 8, cy] : [cx + 8, cy];
        minus = positiveOnA ? [cx + 8, cy] : [cx - 8, cy];
    } else {
        plus = positiveOnA ? [cx, cy - 8] : [cx, cy + 8];
        minus = positiveOnA ? [cx, cy + 8] : [cx, cy - 8];
    }
    const leadA = orient === 'H'
        ? `<line x1="${cx - half}" y1="${cy}" x2="${cx - r}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy - half}" x2="${cx}" y2="${cy - r}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    const leadB = orient === 'H'
        ? `<line x1="${cx + r}" y1="${cy}" x2="${cx + half}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy + r}" x2="${cx}" y2="${cy + half}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    return `<g class="esq-sym">
        ${leadA}${leadB}
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--esq-bg)" stroke="var(--esq-stroke)" stroke-width="2"/>
        <text x="${plus[0]}" y="${plus[1]}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="var(--esq-stroke)">+</text>
        <text x="${minus[0]}" y="${minus[1]}" text-anchor="middle" dominant-baseline="central" font-size="16" font-weight="700" fill="var(--esq-stroke)">−</text>
        ${textosSymCircle(cx, cy, r, orient, label, valor, 'V')}
    </g>`;
}

/**
 * A seta vai do 1º para o 2º nó da netlist: é o sentido em que o backend
 * faz a corrente da fonte circular por dentro dela (convenção SPICE).
 * fromAtoB = true quando o 1º nó (A) está à esquerda ou em cima.
 */
function symCurrentSource(cx, cy, orient, label, valor, fromAtoB) {
    const r = 18;
    const half = ESQ.BODY / 2;
    let arrowD;
    if (orient === 'H') {
        const x1 = fromAtoB ? cx - r * 0.55 : cx + r * 0.55;
        const x2 = fromAtoB ? cx + r * 0.55 : cx - r * 0.55;
        arrowD = `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="var(--esq-stroke)" stroke-width="2" marker-end="url(#esq-arrow-curr)"/>`;
    } else {
        const y1 = fromAtoB ? cy - r * 0.55 : cy + r * 0.55;
        const y2 = fromAtoB ? cy + r * 0.55 : cy - r * 0.55;
        arrowD = `<line x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2}" stroke="var(--esq-stroke)" stroke-width="2" marker-end="url(#esq-arrow-curr)"/>`;
    }
    const leadA = orient === 'H'
        ? `<line x1="${cx - half}" y1="${cy}" x2="${cx - r}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy - half}" x2="${cx}" y2="${cy - r}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    const leadB = orient === 'H'
        ? `<line x1="${cx + r}" y1="${cy}" x2="${cx + half}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy + r}" x2="${cx}" y2="${cy + half}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    return `<g class="esq-sym">
        ${leadA}${leadB}
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--esq-bg)" stroke="var(--esq-stroke)" stroke-width="2"/>
        ${arrowD}
        ${textosSymCircle(cx, cy, r, orient, label, valor, 'A')}
    </g>`;
}

/**
 * Convenção da API: corrente positiva sai de A (Out+, Nos[1]) e entra em B (Out−, Nos[2]).
 * fromAtoB desenha a seta do lado geométrico A para o B. positiveOnA põe o + em A.
 * Os dois flags já acompanham rotação e espelhamento de quem chama.
 */
function symDependentSource(tipo, cx, cy, orient, label, valor, alvoCtrl, fromAtoB, positiveOnA) {
    const half = ESQ.BODY / 2;
    const size = 18;
    const letter = { VCVS: 'E', VCCS: 'G', CCVS: 'H', CCCS: 'F' }[tipo] || '?';
    const corrente = tipo === 'CCCS' || tipo === 'VCCS';
    const deA = fromAtoB !== false;
    const maisEmA = positiveOnA !== false;
    const leadA = orient === 'H'
        ? `<line x1="${cx - half}" y1="${cy}" x2="${cx - size}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy - half}" x2="${cx}" y2="${cy - size}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    const leadB = orient === 'H'
        ? `<line x1="${cx + size}" y1="${cy}" x2="${cx + half}" y2="${cy}" stroke="var(--esq-wire)" stroke-width="2"/>`
        : `<line x1="${cx}" y1="${cy + size}" x2="${cx}" y2="${cy + half}" stroke="var(--esq-wire)" stroke-width="2"/>`;
    const diamond = `<polygon points="${cx - size},${cy} ${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size}" fill="var(--esq-bg)" stroke="var(--esq-stroke)" stroke-width="2"/>`;
    const alcance = size * 0.42;
    let marca = '';
    let lettX = cx;
    let lettY = cy;
    if (corrente) {
        let x1 = cx, y1 = cy, x2 = cx, y2 = cy;
        if (orient === 'H') {
            x1 = deA ? cx - alcance : cx + alcance;
            x2 = deA ? cx + alcance : cx - alcance;
            lettY = cy - 8;
        } else {
            y1 = deA ? cy - alcance : cy + alcance;
            y2 = deA ? cy + alcance : cy - alcance;
            lettX = cx + 9;
        }
        marca = `<line class="esq-seta-fonte" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--esq-stroke)" stroke-width="2" marker-end="url(#esq-arrow-curr)"/>`;
    } else {
        let plus, minus;
        if (orient === 'H') {
            plus = maisEmA ? [cx - 8, cy] : [cx + 8, cy];
            minus = maisEmA ? [cx + 8, cy] : [cx - 8, cy];
            lettY = cy - 9;
        } else {
            plus = maisEmA ? [cx, cy - 8] : [cx, cy + 8];
            minus = maisEmA ? [cx, cy + 8] : [cx, cy - 8];
            lettX = cx + 10;
        }
        marca = `<text class="esq-polo" x="${plus[0]}" y="${plus[1]}" text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="700" fill="var(--esq-stroke)">+</text><text class="esq-polo" x="${minus[0]}" y="${minus[1]}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="var(--esq-stroke)">−</text>`;
    }
    const titulo = corrente
        ? 'Corrente positiva de A (Out+) para B (Out−)'
        : 'Polo positivo em A (Out+), negativo em B (Out−)';
    const lett = `<text class="esq-letra-dep" x="${lettX}" y="${lettY}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="var(--esq-ctrl)">${letter}</text>`;
    let ctrlText = '';
    if (alvoCtrl) {
        const cx2 = orient === 'H' ? cx : cx + size + 30;
        const cy2 = orient === 'H' ? cy + half + 18 : cy + 14;
        ctrlText = `<text x="${cx2}" y="${cy2}" text-anchor="${orient === 'H' ? 'middle' : 'start'}" dominant-baseline="${orient === 'H' ? 'hanging' : 'central'}" class="esq-label--ctrl">ctrl: ${escapeXml(alvoCtrl)}</text>`;
    }
    return `<g class="esq-sym"><title>${titulo}</title>
        ${leadA}${leadB}${diamond}${marca}${lett}
        ${textosSymCircle(cx, cy, size, orient, label, valor, '')}
        ${ctrlText}
    </g>`;
}

function drawSimbolo(comp, cx, cy, orient) {
    const t = comp.tipo;
    let svg = '';
    if (t === 'Resistor') svg = symResistor(cx, cy, orient, comp.nome, comp.valor);
    else if (t === 'Capacitor') svg = symCapacitor(cx, cy, orient, comp.nome, comp.valor);
    else if (t === 'Inductor') svg = symInductor(cx, cy, orient, comp.nome, comp.valor);
    else if (t === 'VoltageSource') svg = symVoltageSource(cx, cy, orient, comp.nome, comp.valor, comp._positiveOnA);
    else if (t === 'CurrentSource') svg = symCurrentSource(cx, cy, orient, comp.nome, comp.valor, comp._fromAtoB);
    else if (t === 'VCVS' || t === 'VCCS' || t === 'CCVS' || t === 'CCCS') {
        const ctrl = (t === 'VCVS' || t === 'VCCS')
            ? (comp.nC != null && comp.nD != null ? `v(${comp.nC},${comp.nD})` : null)
            : (comp.alvo || null);
        svg = symDependentSource(t, cx, cy, orient, comp.nome, comp.valor, ctrl, comp._fromAtoB, comp._positiveOnA);
    }

    // FASE 4 (B): tooltip nativo SVG via <title> com a impedância dos passivos.
    if (svg && (t === 'Resistor' || t === 'Capacitor' || t === 'Inductor')) {
        const z = _impedanciaCompPassivo(comp, _omegaAtual());
        if (z) {
            let titleTxt;
            if (z.especial === 'aberto') titleTxt = `${comp.nome} (${z.simbolo} = ${comp.valor})\n${z.formula}`;
            else if (z.especial === 'curto') titleTxt = `${comp.nome} (${z.simbolo} = ${comp.valor})\n${z.formula}`;
            else titleTxt = `${comp.nome} (${z.simbolo} = ${comp.valor})\n${z.formula}\nZ = ${_fmtComplexRet(z.re, z.im)} Ω\nZ = ${_fmtPolarEng(z.mod, z.phaseDeg)} Ω`;
            svg = svg.replace('<g class="esq-sym">', `<g class="esq-sym"><title>${escapeXml(titleTxt)}</title>`);
        }
    }
    return svg;
}

/** Âncora de um terminal de trafo no esquemático (barra de nós ou linha GND). */
function trafoAnchorNo(no, parceiro, nodeX, NODE_Y, GND_Y) {
    if (no === 0) {
        const xRef = parceiro !== 0 && nodeX.has(parceiro) ? nodeX.get(parceiro) : null;
        if (xRef == null) return null;
        return { x: xRef, y: GND_Y };
    }
    if (!nodeX.has(no)) return null;
    return { x: nodeX.get(no), y: NODE_Y };
}

function trafoPodeDesenharInline(trafo, nodeX) {
    if (trafo.nC == null || trafo.nD == null) return false;
    const nos = [trafo.nA, trafo.nB, trafo.nC, trafo.nD].filter(n => n !== 0);
    if (!nos.length) return false;
    return nos.every(n => nodeX.has(n));
}

function trafoBandY(NODE_Y, GND_Y, index, total, reserveBelow = 0) {
    const yStart = NODE_Y + ESQ.NODE_R + 14;
    const yEnd = GND_Y - 22 - Math.max(0, reserveBelow);
    const band = Math.max(36, (yEnd - yStart) / Math.max(1, total));
    return {
        yTop: yStart + index * band + 4,
        yBot: yStart + (index + 1) * band - 6
    };
}

function trafoReturnReserve(trafo, returns) {
    let maxShunts = 0;
    [trafo.nA, trafo.nB, trafo.nC, trafo.nD].forEach(no => {
        if (returns.has(no)) maxShunts = Math.max(maxShunts, returns.get(no).shunts.length);
    });
    if (!maxShunts) return 0;
    return maxShunts * (ESQ.BODY + 18) + 14;
}

/** Atribui faixas horizontais quando vários trafos compartilham a mesma região x. */
function layoutTrafosInline(inline, nodeX, bb) {
    const layouts = inline.map(t => {
        const xPriRef = esqTrafoBusRef(t.nA, t.nB, bb, nodeX);
        const xSecRef = esqTrafoBusRef(t.nC, t.nD, bb, nodeX);
        return {
            trafo: t,
            xPriRef,
            xSecRef,
            xLo: Math.min(xPriRef, xSecRef),
            xHi: Math.max(xPriRef, xSecRef),
            lane: 0
        };
    });

    layouts.forEach((lay, i) => {
        let lane = 0;
        const pad = 24;
        while (layouts.some((o, j) => j < i && o.lane === lane
            && !(o.xHi + pad < lay.xLo || lay.xHi + pad < o.xLo))) {
            lane++;
        }
        lay.lane = lane;
    });

    return layouts;
}

function svgTrafoRouteToCoilTop(xBus, yBus, xCoil, yTop) {
    if (Math.abs(xBus - xCoil) < 0.5) {
        return `<line class="trafo-stub" x1="${xBus}" y1="${yBus}" x2="${xCoil}" y2="${yTop}"/>`;
    }
    return `<path class="trafo-stub" fill="none" d="M ${xBus} ${yBus} L ${xBus} ${yTop} L ${xCoil} ${yTop}"/>`;
}

function svgTrafoRouteToCoilBot(xGnd, yGnd, xCoil, yBot) {
    if (Math.abs(xGnd - xCoil) < 0.5) {
        return `<line class="trafo-stub" x1="${xGnd}" y1="${yGnd}" x2="${xCoil}" y2="${yBot}"/>`;
    }
    return `<path class="trafo-stub" fill="none" d="M ${xGnd} ${yGnd} L ${xGnd} ${yBot} L ${xCoil} ${yBot}"/>`;
}

function svgTrafoEspiral(cx, yTop, yBot, coilClass) {
    const arcs = [];
    const step = Math.max(12, (yBot - yTop - 8) / 4);
    for (let i = 0; i < 4; i++) {
        const yA = yTop + 4 + i * step;
        const yB = Math.min(yBot - 4, yA + step * 0.85);
        arcs.push(`<path class="trafo-coil ${coilClass}" d="M ${cx},${yA} Q ${cx + 10},${(yA + yB) / 2} ${cx},${yB}"/>`);
    }
    return arcs.join('');
}

/**
 * Símbolo IEEE de trafo (duas bobinas + núcleo + polaridade) para uso inline ou no painel.
 */
function svgTrafoSymbol(xPri, xSec, yTop, yBot, trafo, opts = {}) {
    const { showName = true, compact = false } = opts;
    const xCoreL = (xPri + xSec) / 2 - 4;
    const xCoreR = (xPri + xSec) / 2 + 4;
    const nucleo = `
        <line class="trafo-nucleo" x1="${xCoreL}" y1="${yTop + 2}" x2="${xCoreL}" y2="${yBot - 2}"/>
        <line class="trafo-nucleo" x1="${xCoreR}" y1="${yTop + 2}" x2="${xCoreR}" y2="${yBot - 2}"/>`;
    const dotPri = `
        <circle class="trafo-dot trafo-dot--pri" cx="${xPri + 12}" cy="${yTop + 2}" r="3.5"/>
        <text class="trafo-pol-label trafo-pol-label--pri" x="${xPri + 12}" y="${yTop - 3}" text-anchor="middle">+</text>`;
    const dotSec = `
        <circle class="trafo-dot trafo-dot--sec" cx="${xSec - 12}" cy="${yTop + 2}" r="3.5"/>
        <text class="trafo-pol-label trafo-pol-label--sec" x="${xSec - 12}" y="${yTop - 3}" text-anchor="middle">+</text>`;
    const labels = compact ? '' : `
        <text class="trafo-side-label trafo-side-label--pri" x="${xPri - 6}" y="${yTop - 10}" text-anchor="middle">Pri</text>
        <text class="trafo-side-label trafo-side-label--sec" x="${xSec + 6}" y="${yTop - 10}" text-anchor="middle">Sec</text>`;
    const nome = showName
        ? `<text class="trafo-symbol-name" x="${(xPri + xSec) / 2}" y="${yBot + 14}" text-anchor="middle">${escapeXml(trafo.nome)}</text>`
        : '';
    return `
        <g class="esq-trafo" data-nome="${escapeXml(trafo.nome)}">
            ${svgTrafoEspiral(xPri, yTop, yBot, 'trafo-coil--pri')}
            ${svgTrafoEspiral(xSec, yTop, yBot, 'trafo-coil--sec')}
            ${nucleo}
            ${dotPri}
            ${dotSec}
            ${labels}
            ${nome}
        </g>`;
}

/**
 * Desenha trafos integrados no SVG principal; devolve SVG parcial e lista de fallback.
 * @param {Map<number,{partner:number,shunts:Array}>} [returnBranches]
 */
function drawTrafosInline(trafos, nodeX, NODE_Y, GND_Y, backbone, returnBranches) {
    if (!trafos || !trafos.length) return { svg: '', fallback: [] };
    const returns = returnBranches || new Map();
    const bb = backbone || new Set();

    const inline = [];
    const fallback = [];
    trafos.forEach(t => {
        if (trafoPodeDesenharInline(t, nodeX)) inline.push(t);
        else fallback.push(t);
    });

    const parts = [];
    const branchLabels = [];
    const trafoLayouts = layoutTrafosInline(inline, nodeX, bb);
    const total = trafoLayouts.length;
    const maxLane = Math.max(0, ...trafoLayouts.map(l => l.lane));
    const laneShiftX = 34;

    trafoLayouts.forEach((lay, idx) => {
        const t = lay.trafo;
        const isReturn = (no) => returns.has(no);
        const ancA = trafoAnchorNo(t.nA, t.nB, nodeX, NODE_Y, GND_Y);
        const ancB = trafoAnchorNo(t.nB, t.nA, nodeX, NODE_Y, GND_Y);
        const ancC = trafoAnchorNo(t.nC, t.nD, nodeX, NODE_Y, GND_Y);
        const ancD = trafoAnchorNo(t.nD, t.nC, nodeX, NODE_Y, GND_Y);
        if (!ancA || !ancB || !ancC || !ancD) {
            fallback.push(t);
            return;
        }

        const xPriRef = lay.xPriRef;
        const xSecRef = lay.xSecRef;
        if (xPriRef == null || xSecRef == null) {
            fallback.push(t);
            return;
        }
        const reserveBelow = trafoReturnReserve(t, returns);
        const { yTop, yBot } = trafoBandY(NODE_Y, GND_Y, idx, total, reserveBelow);

        const xShift = (lay.lane - maxLane / 2) * laneShiftX;
        const xLo = Math.min(xPriRef, xSecRef);
        const xHi = Math.max(xPriRef, xSecRef);
        const span = Math.max(xHi - xLo, 40);
        const gap = Math.max(56, span * 0.38);
        const xMid = (xLo + xHi) / 2 + xShift;
        const priLeft = xPriRef <= xSecRef;
        const xCoilPri = (priLeft ? xMid - gap / 2 : xMid + gap / 2);
        const xCoilSec = (priLeft ? xMid + gap / 2 : xMid - gap / 2);

        const routeTo = (anc, xCoil, coilY, skip) => {
            if (skip) return '';
            if (Math.abs(coilY - yTop) < 1) {
                return svgTrafoRouteToCoilTop(anc.x, anc.y, xCoil, yTop);
            }
            return svgTrafoRouteToCoilBot(anc.x, anc.y, xCoil, yBot);
        };

        parts.push(`<g class="esq-trafo-wires" data-nome="${escapeXml(t.nome)}">`);
        parts.push(routeTo(ancA, xCoilPri, yTop, isReturn(t.nA)));
        parts.push(routeTo(ancB, xCoilPri, yBot, isReturn(t.nB)));
        parts.push(routeTo(ancC, xCoilSec, yTop, isReturn(t.nC)));
        parts.push(routeTo(ancD, xCoilSec, yBot, isReturn(t.nD)));
        parts.push('</g>');
        parts.push(svgTrafoSymbol(xCoilPri, xCoilSec, yTop, yBot, t, { compact: true }));

        [[t.nA, xCoilPri], [t.nB, xCoilPri], [t.nC, xCoilSec], [t.nD, xCoilSec]].forEach(([no, xCoil]) => {
            if (!isReturn(no)) return;
            const rb = returns.get(no);
            parts.push(svgTrafoReturnBranch(xCoil, yBot, GND_Y, rb.shunts));
            const labelY = yBot + (GND_Y - 8 - yBot) / 2;
            branchLabels.push(`<text x="${xCoil + 18}" y="${labelY}" class="esq-label--node esq-label--branch">${no}</text>`);
        });
    });

    return { svg: parts.join('') + branchLabels.join(''), fallback };
}

function setupAjudaConvencoes() {
    const el = document.getElementById('ajudaConvencoesBasicas');
    if (!el) return;
    try {
        if (localStorage.getItem('simAjudaConvencoesOpen') === '1') el.open = true;
        el.addEventListener('toggle', () => {
            localStorage.setItem('simAjudaConvencoesOpen', el.open ? '1' : '0');
        });
    } catch (_) { /* ignore */ }
}

/**
 * Monta o HTML do esquemático a partir de uma topologia (sem ler o DOM).
 * @param {Array} topologia
 * @returns {{ html: string, meta: object }}
 */
function buildEsquematicoFromTopologia(topologia) {
    const meta = {
        status: 'ok',
        topologiaCount: topologia.length,
        trafosInline: 0,
        trafosFallback: 0,
        satellites: [],
        returnBranches: [],
        visibleNodes: [],
        hiddenNodes: [],
        layoutNodes: [],
        nodeX: new Map(),
        NODE_Y: 0,
        GND_Y: 0,
        totalW: 0,
        H: 0,
        chains: [],
        shunts: [],
        shuntsInTrafoReturn: 0
    };

    if (!topologia.length) {
        meta.status = 'empty';
        return { html: '<div class="esq-empty">Adicione componentes para visualizar o esquemático.</div>', meta };
    }

    const { nonGroundNodes, shunts, series, trafos } = analyzeTopology(topologia);
    meta.shunts = shunts;

    if (!nonGroundNodes.length && (!trafos || !trafos.length)) {
        meta.status = 'degenerate';
        return { html: '<div class="esq-empty">Topologia degenerada: todos os terminais estão no terra. Conecte ao menos um nó não-zero.</div>', meta };
    }
    if (!nonGroundNodes.length && trafos && trafos.length) {
        meta.status = 'trafo_only';
        meta.trafosFallback = trafos.length;
        return { html: renderPainelTrafos(trafos, false), meta };
    }

    const { visibleNodes, hiddenNodes, chains } = consolidateSeries(series, shunts, nonGroundNodes);
    meta.visibleNodes = [...visibleNodes];
    meta.hiddenNodes = [...hiddenNodes];
    meta.chains = chains;

    assignSeriesRows(chains);
    assignShuntLanes(shunts);

    const backbone = esqBackboneNodes(chains, series);
    const satellites = esqTrafoSatellites(trafos, series, backbone);
    meta.satellites = [...satellites];
    const returnBranches = esqTrafoReturnBranches(trafos, series, shunts, backbone, satellites);
    meta.returnBranches = [...returnBranches.keys()];
    const shuntsInTrafoReturn = new Set();
    returnBranches.forEach(rb => rb.shunts.forEach(s => shuntsInTrafoReturn.add(s)));
    meta.shuntsInTrafoReturn = shuntsInTrafoReturn.size;

    const layoutNodes = visibleNodes.filter(n => !satellites.has(n));
    meta.layoutNodes = [...layoutNodes];
    const { pos: nodeX, totalW } = nodePositions(layoutNodes, shunts, chains);
    esqAlignSatellites(trafos, backbone, nodeX, satellites);
    meta.nodeX = new Map(nodeX);
    meta.totalW = totalW;

    const maxRow = chains.reduce((m, s) => Math.max(m, s._row), -1);
    const topAboveNodes = (maxRow + 1) * ESQ.SERIES_ROW_H + 40;
    const NODE_Y = topAboveNodes + 50;
    const GND_Y = NODE_Y + ESQ.SHUNT_HEIGHT;
    const H = GND_Y + 80;
    meta.NODE_Y = NODE_Y;
    meta.GND_Y = GND_Y;
    meta.H = H;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${H}" class="esq-svg" role="img" aria-label="Esquemático do circuito">`);
    parts.push(`<defs>
        <marker id="esq-arrow-curr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--esq-stroke)"/>
        </marker>
    </defs>`);

    const gndStart = ESQ.MARGIN_X / 2;
    const gndEnd = totalW - ESQ.MARGIN_X / 2;
    parts.push(`<line x1="${gndStart}" y1="${GND_Y}" x2="${gndEnd}" y2="${GND_Y}" stroke="var(--esq-wire)" stroke-width="2"/>`);

    const gx = (gndStart + gndEnd) / 2;
    parts.push(`<g class="esq-gnd">
        <line x1="${gx - 14}" y1="${GND_Y + 8}" x2="${gx + 14}" y2="${GND_Y + 8}" stroke="var(--esq-gnd)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="${gx - 9}" y1="${GND_Y + 14}" x2="${gx + 9}" y2="${GND_Y + 14}" stroke="var(--esq-gnd)" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="${gx - 4}" y1="${GND_Y + 20}" x2="${gx + 4}" y2="${GND_Y + 20}" stroke="var(--esq-gnd)" stroke-width="2.5" stroke-linecap="round"/>
        <text x="${gx + 22}" y="${GND_Y + 14}" font-size="11" fill="var(--esq-gnd)" dominant-baseline="central">GND</text>
    </g>`);

    chains.forEach(chain => {
        const xL = nodeX.get(chain.leftNode);
        const xR = nodeX.get(chain.rightNode);
        if (xL == null || xR == null) return;
        const y = NODE_Y - ESQ.SERIES_BASE_OFFSET - chain._row * ESQ.SERIES_ROW_H;
        const halfBody = ESQ.BODY / 2;
        const K = chain.components.length;

        parts.push(`<line x1="${xL}" y1="${NODE_Y - ESQ.NODE_R}" x2="${xL}" y2="${y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
        parts.push(`<line x1="${xR}" y1="${NODE_Y - ESQ.NODE_R}" x2="${xR}" y2="${y}" stroke="var(--esq-wire)" stroke-width="2"/>`);

        let lastEndX = xL;
        for (let i = 0; i < K; i++) {
            const cx = xL + (i + 0.5) * (xR - xL) / K;
            parts.push(`<line x1="${lastEndX}" y1="${y}" x2="${cx - halfBody}" y2="${y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
            const item = chain.components[i];
            item.comp._positiveOnA = (item.leftTerminal === 'A');
            item.comp._fromAtoB = (item.leftTerminal === 'A');
            parts.push(drawSimbolo(item.comp, cx, y, 'H'));
            lastEndX = cx + halfBody;
        }
        parts.push(`<line x1="${lastEndX}" y1="${y}" x2="${xR}" y2="${y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
    });

    shunts.filter(s => !shuntsInTrafoReturn.has(s)).forEach(s => {
        const xN = nodeX.get(s.nodeUp);
        const laneX = xN + s._lane * ESQ.LANE_W;
        if (Math.abs(laneX - xN) > 0.5) {
            parts.push(`<line x1="${xN}" y1="${NODE_Y}" x2="${laneX}" y2="${NODE_Y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
        }
        const midY = (NODE_Y + GND_Y) / 2;
        const halfBody = ESQ.BODY / 2;
        parts.push(`<line x1="${laneX}" y1="${NODE_Y}" x2="${laneX}" y2="${midY - halfBody}" stroke="var(--esq-wire)" stroke-width="2"/>`);
        parts.push(`<line x1="${laneX}" y1="${midY + halfBody}" x2="${laneX}" y2="${GND_Y}" stroke="var(--esq-wire)" stroke-width="2"/>`);
        s._positiveOnA = s.positiveOnTop;
        s._fromAtoB = s.positiveOnTop;
        parts.push(drawSimbolo(s, laneX, midY, 'V'));
    });

    const { svg: trafoSvg, fallback: trafosFallback } = drawTrafosInline(trafos, nodeX, NODE_Y, GND_Y, backbone, returnBranches);
    meta.trafosInline = (trafos || []).length - trafosFallback.length;
    meta.trafosFallback = trafosFallback.length;
    if (trafoSvg) parts.push(trafoSvg);

    visibleNodes.filter(n => !satellites.has(n)).forEach(n => {
        const x = nodeX.get(n);
        if (x == null) return;
        parts.push(`<circle cx="${x}" cy="${NODE_Y}" r="${ESQ.NODE_R}" fill="var(--esq-node-fill)" stroke="var(--esq-node-stroke)" stroke-width="2"/>`);
        parts.push(`<text x="${x}" y="${NODE_Y}" class="esq-label--node">${n}</text>`);
    });

    parts.push(`</svg>`);

    const painelTrafos = trafosFallback.length ? renderPainelTrafos(trafosFallback, true) : '';
    if (painelTrafos) meta.status = 'fallback_panel';

    return { html: parts.join('') + painelTrafos, meta };
}

/**
 * Converte lista de componente de exemplo para topologia do esquemático.
 * @param {Array} circuito
 */
function circuitoExemploParaTopologia(circuito) {
    return circuito.map(c => {
        const nos = c.Nos || [];
        const item = {
            tipo: c.Tipo,
            nome: c.Componente,
            valor: String(c.Valor ?? ''),
            nA: nos[0],
            nB: nos[1],
            nC: null,
            nD: null,
            alvo: c.Alvo || null
        };
        if (nos.length >= 4) { item.nC = nos[2]; item.nD = nos[3]; }
        else if (nos.length === 3) { item.nC = nos[2]; }
        return item;
    });
}

/**
 * Auditoria automática do esquemático (layout + SVG) para testes e regressão.
 * @param {Array} topologia
 * @returns {{ ok: boolean, errors: string[], warnings: string[], meta: object }}
 */
function auditarEsquematico(topologia) {
    const errors = [];
    const warnings = [];
    let meta = {};

    try {
        const built = buildEsquematicoFromTopologia(topologia);
        const { html } = built;
        meta = built.meta;

        if (meta.status === 'empty') {
            warnings.push('circuito vazio');
            return { ok: true, errors, warnings, meta };
        }
        if (meta.status === 'degenerate') {
            warnings.push('topologia degenerada (só GND)');
            return { ok: true, errors, warnings, meta };
        }
        if (meta.status === 'trafo_only') {
            warnings.push('apenas painel de trafos (sem malha principal)');
            return { ok: true, errors, warnings, meta };
        }

        if (meta.totalW <= 0 || meta.H <= 0) {
            errors.push('viewBox inválido (largura ou altura ≤ 0)');
        }
        if (!html.includes('esq-svg') && meta.status !== 'trafo_only') {
            errors.push('SVG principal ausente');
        }

        const nodeX = meta.nodeX;
        const mustPosition = new Set([...meta.visibleNodes, ...meta.satellites]);
        const nonGnd = new Set();
        topologia.forEach(c => {
            [c.nA, c.nB, c.nC, c.nD].forEach(n => { if (n !== 0 && n != null) nonGnd.add(n); });
        });
        nonGnd.forEach(n => {
            if ((meta.hiddenNodes || []).includes(n)) return;
            if (!mustPosition.has(n) && !meta.satellites.includes(n)) return;
            if (!nodeX.has(n)) {
                errors.push(`nó ${n} sem posição horizontal (nodeX)`);
            }
        });

        meta.chains.forEach(ch => {
            const xL = nodeX.get(ch.leftNode);
            const xR = nodeX.get(ch.rightNode);
            if (xL == null || xR == null) {
                errors.push(`chain ${ch.leftNode}–${ch.rightNode} com nó sem posição`);
            } else if (xL >= xR) {
                errors.push(`chain ${ch.leftNode}–${ch.rightNode}: x esquerdo (${xL.toFixed(0)}) ≥ x direito (${xR.toFixed(0)})`);
            }
        });

        const halfBody = ESQ.BODY / 2;
        const gndMargin = 6;
        const midY = (meta.NODE_Y + meta.GND_Y) / 2;
        const returnNodeSet = new Set(meta.returnBranches);
        meta.shunts.forEach(s => {
            if (returnNodeSet.has(s.nodeUp)) {
                const zoneTop = meta.NODE_Y + ESQ.NODE_R + 50;
                const zoneBot = meta.GND_Y - 8;
                const slotH = Math.max(ESQ.BODY + 12, zoneBot - zoneTop);
                const compBot = zoneTop + slotH * 0.5 + halfBody;
                if (compBot > meta.GND_Y - gndMargin) {
                    errors.push(`ramo de retorno ${s.nome} (nó ${s.nodeUp}) invade GND`);
                }
                return;
            }
            const compBot = midY + halfBody;
            if (compBot > meta.GND_Y - gndMargin) {
                errors.push(`shunt ${s.nome} (nó ${s.nodeUp}) invade GND (base=${compBot.toFixed(0)}, GND=${meta.GND_Y})`);
            }
        });

        if (meta.trafosFallback > 0) {
            warnings.push(`${meta.trafosFallback} trafo(s) no painel alternativo (topologia atípica)`);
        }

        const satSet = new Set(meta.satellites);
        const busXs = meta.visibleNodes
            .filter(n => !satSet.has(n))
            .map(n => nodeX.get(n))
            .filter(x => x != null);
        for (let i = 0; i < busXs.length; i++) {
            for (let j = i + 1; j < busXs.length; j++) {
                if (Math.abs(busXs[i] - busXs[j]) < 3) {
                    warnings.push(`nós visíveis sobrepostos em x≈${busXs[i].toFixed(0)}`);
                }
            }
        }

        topologia.forEach(c => {
            if (c.tipo === 'Transformer') return;
            const esc = c.nome.replace(/&/g, '&amp;').replace(/</g, '&lt;');
            if (!html.includes(esc) && !html.includes(c.nome)) {
                warnings.push(`rótulo "${c.nome}" não encontrado no SVG`);
            }
        });

        if (meta.returnBranches.length > 0) {
            const reserve = ESQ.BODY + 32;
            meta.returnBranches.forEach(() => {
                const yEnd = meta.GND_Y - 22 - reserve;
                if (yEnd < meta.NODE_Y + ESQ.NODE_R + 40) {
                    warnings.push('faixa do trafo muito comprimida para ramo de retorno');
                }
            });
        }

    } catch (e) {
        errors.push(`exceção: ${e.message}`);
    }

    return { ok: errors.length === 0, errors, warnings, meta };
}

/**
 * Renderiza o esquemático com base no estado atual do DOM, dentro do contêiner #esquematicoWrap.
 */
function renderEsquematico() {
    const wrap = document.getElementById('esquematicoWrap');
    if (!wrap) return;
    wrap.innerHTML = buildEsquematicoFromTopologia(getTopologiaAtual()).html;
}

/**
 * FASE 5.2: gera o HTML/SVG do painel de transformadores ideais que aparece
 * abaixo do esquemático principal. Cada trafo é desenhado como duas bobinas
 * em espiral (símbolo IEEE) com os 4 nós rotulados e a razão N1:N2.
 *
 * @param {Array} trafos - Lista de objetos {tipo:'Transformer', nome, nA, nB, nC, nD, valor}.
 * @param {boolean} [fallback=false] - Se true, painel exibido só para topologias não integráveis.
 * @returns {string}
 */
function renderPainelTrafos(trafos, fallback = false) {
    if (!trafos || !trafos.length) return '';
    const cards = trafos.map(t => {
        const W = 240, H = 145;
        const xPri = 78, xSec = 162, yTop = 38, yBot = 108;

        const stubs = `
            <line class="trafo-stub" x1="22" y1="${yTop}" x2="${xPri}" y2="${yTop}"/>
            <line class="trafo-stub" x1="22" y1="${yBot}" x2="${xPri}" y2="${yBot}"/>
            <line class="trafo-stub" x1="${xSec}" y1="${yTop}" x2="${W - 22}" y2="${yTop}"/>
            <line class="trafo-stub" x1="${xSec}" y1="${yBot}" x2="${W - 22}" y2="${yBot}"/>
            <text class="trafo-node-label" x="12" y="${yTop + 4}" text-anchor="middle">${escapeXml(t.nA)}</text>
            <text class="trafo-node-label" x="12" y="${yBot + 14}" text-anchor="middle">${escapeXml(t.nB)}</text>
            <text class="trafo-node-label" x="${W - 12}" y="${yTop + 4}" text-anchor="middle">${escapeXml(t.nC)}</text>
            <text class="trafo-node-label" x="${W - 12}" y="${yBot + 14}" text-anchor="middle">${escapeXml(t.nD)}</text>`;

        const valorTexto = (t.valor || '1').includes(':') ? t.valor : `n=${t.valor}`;
        return `
            <div class="trafo-card">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="trafo-svg" role="img" aria-label="Transformador ${escapeXml(t.nome)}">
                    ${stubs}
                    ${svgTrafoSymbol(xPri, xSec, yTop, yBot, t, { showName: true, compact: false })}
                </svg>
                <div class="trafo-info">
                    <strong>${escapeXml(t.nome)}</strong>
                    <span class="trafo-razao">${escapeXml(valorTexto)}</span>
                    <span class="trafo-nos">Pri: ${escapeXml(t.nA)}/${escapeXml(t.nB)} &middot; Sec: ${escapeXml(t.nC)}/${escapeXml(t.nD)}</span>
                </div>
            </div>`;
    }).join('');
    const nota = fallback
        ? 'Estes transformadores usam topologia que n&atilde;o coube no esquem&aacute;tico principal (n&oacute;s internos ou liga&ccedil;&otilde;es incomuns). Os demais aparecem integrados ao circuito.'
        : 'Trafos ideais (4 terminais). Os marcadores <strong class="trafo-legend-pri">+ Pri</strong> e <strong class="trafo-legend-sec">+ Sec</strong> indicam a polaridade convencional.';
    return `
        <div class="trafo-panel">
            <h4 class="trafo-panel-title">${fallback ? 'Transformadores (visualiza\u00e7\u00e3o alternativa)' : 'Transformadores ideais'}</h4>
            <p class="trafo-panel-note">${nota}</p>
            <div class="trafo-panel-grid">${cards}</div>
        </div>`;
}

/* ---------- Live preview & tabs ---------- */

let _esqDebounceTimer = null;
function agendarRerenderEsquematico() {
    if (_esqDebounceTimer) clearTimeout(_esqDebounceTimer);
    _esqDebounceTimer = setTimeout(() => {
        try { renderEsquematico(); }
        catch (e) { /* preview não pode quebrar a UI; falha silenciosa */ }
        try { validarTopologia(); }
        catch (e) { /* validação não pode quebrar a UI; falha silenciosa */ }
        try { salvarEstadoLocal(); }
        catch (e) { /* persistência não pode quebrar a UI; falha silenciosa */ }
    }, 180);
}

function setupEsquematicoLive() {
    const lista = document.getElementById('listaComponentes');
    if (!lista) return;
    const obs = new MutationObserver(agendarRerenderEsquematico);
    obs.observe(lista, { childList: true, subtree: true });
    lista.addEventListener('input', agendarRerenderEsquematico);
    lista.addEventListener('change', agendarRerenderEsquematico);
    const toggleAc = document.getElementById('toggleModoAc');
    if (toggleAc) toggleAc.addEventListener('change', agendarRerenderEsquematico);
    renderEsquematico();
}

function setupOutputTabs() {
    const tabs = document.querySelectorAll('.output-tab');
    const panels = {
        'placa': document.getElementById('painelPlaca'),
        'resultados': document.getElementById('resultado'),
        'esquematico': document.getElementById('painelEsquematico')
    };
    tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            tabs.forEach(b => {
                const isActive = b === btn;
                b.classList.toggle('is-active', isActive);
                b.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
            Object.entries(panels).forEach(([k, el]) => {
                if (!el) return;
                const isActive = k === target;
                el.classList.toggle('is-active', isActive);
                el.hidden = !isActive;
            });
        });
    });
}

function ativarTab(tabId) {
    const ids = { placa: 'tabBtnPlaca', resultados: 'tabBtnResultados', esquematico: 'tabBtnEsquematico' };
    const btn = document.getElementById(ids[tabId] || ids.esquematico);
    if (btn) btn.click();
}

/* ============================================================
 * FASE 3.C — Adicionar em Série/Paralelo via diálogo
 * Não altera a lógica matemática nem o gerador de JSON.
 * Apenas reescreve nós do componente de referência e/ou
 * cria um novo componente com nós pré-calculados via add().
 * ============================================================ */

/** @type {?HTMLLIElement} */
let _dlgRefItem = null;

/**
 * Retorna o próximo número de nó livre no circuito (max + 1, sempre >= 1).
 * Inspeciona todos os campos no-a / no-b / no-c / no-d das comp-item.
 *
 * @returns {number}
 */
function obterProximoNo() {
    const todos = new Set();
    document.querySelectorAll('.comp-item').forEach(item => {
        ['no-a', 'no-b', 'no-c', 'no-d'].forEach(cls => {
            const el = item.querySelector('.' + cls);
            if (el) {
                const n = parseInt(el.value, 10);
                if (Number.isFinite(n)) todos.add(n);
            }
        });
    });
    let max = -1;
    todos.forEach(n => { if (n > max) max = n; });
    return Math.max(max + 1, 1);
}

/**
 * Abre o diálogo de "componente relacionado" para o card de comp-item passado.
 * Popula os labels com os nós atuais da referência e reseta o estado do form.
 *
 * @param {HTMLLIElement} compItemEl - O elemento .comp-item de referência.
 */
function abrirDialogoRelacionar(compItemEl) {
    const dlg = document.getElementById('dlgRelacionar');
    if (!dlg || !compItemEl) return;
    const nomeEl = compItemEl.querySelector('.nome-comp');
    const noAEl = compItemEl.querySelector('.no-a');
    const noBEl = compItemEl.querySelector('.no-b');
    if (!nomeEl || !noAEl || !noBEl) return;

    _dlgRefItem = compItemEl;

    document.getElementById('dlgRefNome').textContent = nomeEl.value || '?';
    document.getElementById('dlgLadoANome').textContent = noAEl.value || '?';
    document.getElementById('dlgLadoBNome').textContent = noBEl.value || '?';

    const radParalelo = dlg.querySelector('input[name="modo"][value="paralelo"]');
    if (radParalelo) radParalelo.checked = true;
    const radLadoA = dlg.querySelector('input[name="lado"][value="A"]');
    if (radLadoA) radLadoA.checked = true;
    const ladoSecao = document.getElementById('dlgLadoSecao');
    if (ladoSecao) ladoSecao.hidden = true;

    dlg.querySelectorAll('.dlg-tipo-btn').forEach(b => b.classList.remove('is-selected'));
    const tipoDefault = dlg.querySelector('.dlg-tipo-btn[data-tipo="Resistor"]');
    if (tipoDefault) tipoDefault.classList.add('is-selected');

    if (typeof dlg.showModal === 'function') {
        dlg.showModal();
    } else {
        dlg.setAttribute('open', '');
    }
}

/**
 * Executa a inserção do novo componente segundo o modo escolhido.
 * - Paralelo: novo componente com os mesmos (nA, nB) da referência.
 * - Série lado A: cria nó M novo; ref vira (M, nB); novo é (nA, M).
 * - Série lado B: cria nó M novo; ref vira (nA, M); novo é (M, nB).
 *
 * Em série, o NOVO componente recebe atributos data-series-* contendo:
 *  - refUid: identificador estável do componente de referência
 *  - side:   'A' ou 'B' (qual lado da ref foi reescrito)
 *  - oldValue: valor original do nó da ref (a ser restaurado se possível)
 *  - newNode: o nó intermediário criado
 * Esses metadados permitem que removerComponente() restaure a ref ao
 * estado pré-inserção quando o novo componente é deletado.
 *
 * @param {'paralelo'|'serie'} modo
 * @param {string} tipo - Tipo do novo componente (Resistor, VoltageSource, ...)
 * @param {'A'|'B'} lado - Lado da inserção (somente se modo='serie').
 */
function executarAdicaoRelacionada(modo, tipo, lado) {
    const refItem = _dlgRefItem;
    if (!refItem) return;
    const refNoAEl = refItem.querySelector('.no-a');
    const refNoBEl = refItem.querySelector('.no-b');
    const refNA = parseInt(refNoAEl?.value, 10);
    const refNB = parseInt(refNoBEl?.value, 10);
    if (!Number.isFinite(refNA) || !Number.isFinite(refNB)) return;

    if (modo === 'paralelo') {
        add(tipo, null, [refNA, refNB]);
        return;
    }

    const refUid = refItem.dataset.uid || '';
    const novoNo = obterProximoNo();
    let oldValue;
    if (lado === 'A') {
        oldValue = refNA;
        refNoAEl.value = String(novoNo);
        refNoAEl.dispatchEvent(new Event('input', { bubbles: true }));
        add(tipo, null, [refNA, novoNo]);
    } else {
        oldValue = refNB;
        refNoBEl.value = String(novoNo);
        refNoBEl.dispatchEvent(new Event('input', { bubbles: true }));
        add(tipo, null, [novoNo, refNB]);
    }

    const lista = document.getElementById('listaComponentes');
    const novoEl = lista ? lista.lastElementChild : null;
    if (novoEl && refUid) {
        novoEl.dataset.seriesRefUid = refUid;
        novoEl.dataset.seriesSide = lado;
        novoEl.dataset.seriesOldValue = String(oldValue);
        novoEl.dataset.seriesNewNode = String(novoNo);
    }
}

/**
 * Remove um componente do DOM com auto-cicatrização da cadeia em série:
 *
 * - Se o componente tem EXATAMENTE 1 filho direto (outro componente
 *   inserido em série com este, e ainda atrelado pelo nó intermediário),
 *   faz "splice": o filho assume a posição estrutural deste no encadeamento.
 *   Concretamente, o terminal "interno" do filho (o que enxergava o
 *   intermediário) é redirecionado para o terminal "externo" deste
 *   componente; e os metadados de inserção em série deste componente são
 *   herdados pelo filho. Resultado: a cadeia continua funcionando como
 *   se este componente nunca tivesse existido (do ponto de vista da
 *   referência original / "avô" na cadeia).
 *
 * - Se o componente NÃO tem filhos (folha da cadeia), faz o restore
 *   simples: restaura o terminal original da referência, desde que ela
 *   ainda use o nó intermediário criado por esta inserção.
 *
 * - Se o componente tem >1 filho adjacente (caso topológico ramificado
 *   raro), faz fallback para restore simples para não introduzir gaps.
 *
 * @param {HTMLLIElement} li - O elemento .comp-item a remover.
 */
function removerComponente(li) {
    if (!li) return;
    // FASE 6 — marca como "em remoção" antes de qualquer manipulação,
    // assim getTopologiaAtual()/gerarJSON() já o ignoram durante a animação
    // (e durante os ajustes de splice em série feitos abaixo).
    li.dataset.removing = '1';
    const myUid = li.dataset.uid;

    const childrenAll = myUid
        ? Array.from(document.querySelectorAll('.comp-item'))
            .filter(el => el !== li && el.dataset.seriesRefUid === myUid)
        : [];

    const parentNA = parseInt(li.querySelector('.no-a')?.value, 10);
    const parentNB = parseInt(li.querySelector('.no-b')?.value, 10);

    const adjacentChildren = childrenAll.filter(child => {
        const cSide = child.dataset.seriesSide;
        const cNewNode = parseInt(child.dataset.seriesNewNode, 10);
        if ((cSide !== 'A' && cSide !== 'B') || !Number.isFinite(cNewNode)) return false;
        const parentVal = cSide === 'A' ? parentNA : parentNB;
        return parentVal === cNewNode;
    });

    if (adjacentChildren.length === 1) {
        const child = adjacentChildren[0];
        const cSide = child.dataset.seriesSide;
        const childInnerSelector = cSide === 'A' ? '.no-b' : '.no-a';
        const parentOuterValue = cSide === 'A' ? parentNB : parentNA;
        const childInnerEl = child.querySelector(childInnerSelector);
        if (childInnerEl && Number.isFinite(parentOuterValue)) {
            childInnerEl.value = String(parentOuterValue);
            childInnerEl.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const parentSeriesRefUid = li.dataset.seriesRefUid;
        if (parentSeriesRefUid) {
            child.dataset.seriesRefUid = parentSeriesRefUid;
            child.dataset.seriesSide = li.dataset.seriesSide;
            child.dataset.seriesOldValue = li.dataset.seriesOldValue;
            child.dataset.seriesNewNode = li.dataset.seriesNewNode;
        } else {
            delete child.dataset.seriesRefUid;
            delete child.dataset.seriesSide;
            delete child.dataset.seriesOldValue;
            delete child.dataset.seriesNewNode;
        }
    } else {
        const refUid = li.dataset.seriesRefUid;
        const side = li.dataset.seriesSide;
        const newNode = parseInt(li.dataset.seriesNewNode, 10);
        const oldValue = parseInt(li.dataset.seriesOldValue, 10);
        if (refUid && (side === 'A' || side === 'B') && Number.isFinite(newNode) && Number.isFinite(oldValue)) {
            const refEl = document.querySelector('.comp-item[data-uid="' + refUid + '"]');
            if (refEl) {
                const sideEl = refEl.querySelector(side === 'A' ? '.no-a' : '.no-b');
                if (sideEl) {
                    const curValue = parseInt(sideEl.value, 10);
                    if (curValue === newNode) {
                        sideEl.value = String(oldValue);
                        sideEl.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                }
            }
        }
    }

    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        li.remove();
    } else {
        li.classList.add('removendo');
        const finalize = () => { li.remove(); };
        li.addEventListener('animationend', finalize, { once: true });
        // Fallback se animationend não disparar (animação cancelada por display:none, etc.)
        setTimeout(() => { if (li.isConnected) li.remove(); }, 300);
    }
    if (typeof agendarRerenderEsquematico === 'function') agendarRerenderEsquematico();
}

/**
 * Instala os event listeners do diálogo: troca de modo, seleção de tipo,
 * cancelamento e submissão. Idempotente.
 */
function setupDialogoRelacionar() {
    const dlg = document.getElementById('dlgRelacionar');
    if (!dlg || dlg.dataset.setupDone === '1') return;
    dlg.dataset.setupDone = '1';

    dlg.querySelectorAll('input[name="modo"]').forEach(r => {
        r.addEventListener('change', () => {
            const checked = dlg.querySelector('input[name="modo"]:checked');
            const isSerie = !!checked && checked.value === 'serie';
            const ladoSecao = document.getElementById('dlgLadoSecao');
            if (ladoSecao) ladoSecao.hidden = !isSerie;
        });
    });

    dlg.querySelectorAll('.dlg-tipo-btn').forEach(b => {
        b.addEventListener('click', () => {
            dlg.querySelectorAll('.dlg-tipo-btn').forEach(x => x.classList.remove('is-selected'));
            b.classList.add('is-selected');
        });
    });

    const cancelar = dlg.querySelector('.dlg-btn-cancel');
    if (cancelar) {
        cancelar.addEventListener('click', () => {
            if (typeof dlg.close === 'function') dlg.close('cancel');
            else dlg.removeAttribute('open');
        });
    }

    const form = document.getElementById('formRelacionar');
    if (form) {
        form.addEventListener('submit', e => {
            e.preventDefault();
            const modoEl = dlg.querySelector('input[name="modo"]:checked');
            const ladoEl = dlg.querySelector('input[name="lado"]:checked');
            const tipoEl = dlg.querySelector('.dlg-tipo-btn.is-selected');
            const modo = modoEl ? modoEl.value : 'paralelo';
            const lado = ladoEl ? ladoEl.value : 'A';
            const tipo = tipoEl ? tipoEl.dataset.tipo : 'Resistor';
            executarAdicaoRelacionada(modo, tipo, lado);
            if (typeof dlg.close === 'function') dlg.close('ok');
            else dlg.removeAttribute('open');
        });
    }
}

/* ============================================================
 * FASE 5.A — Persistência local + Exportação SVG/PNG
 * Salva o circuito automaticamente em localStorage e oferece
 * restauração via banner. Permite baixar o esquemático em SVG ou PNG.
 * Não toca no contrato com o backend Wolfram.
 * ============================================================ */

const _STORAGE_KEY_CIRCUITO = 'circuitoSalvo';
const _STATE_VERSION = 1;

/**
 * Serializa todo o estado do circuito (modo, frequência, lista de
 * componentes com nós/valores/metadados de série) em um objeto plano.
 *
 * @returns {Object} estado serializado, pronto para JSON.stringify.
 */
function coletarEstadoCompleto() {
    const componentes = [];
    document.querySelectorAll('.comp-item').forEach(item => {
        const tipo = item.dataset.tipo;
        const ds = item.dataset;
        const seriesMeta = ds.seriesRefUid ? {
            refUid: ds.seriesRefUid,
            side: ds.seriesSide || null,
            oldValue: ds.seriesOldValue || null,
            newNode: ds.seriesNewNode || null
        } : null;

        componentes.push({
            uid: ds.uid || null,
            tipo,
            nome: (item.querySelector('.nome-comp')?.value || '').trim(),
            nos: {
                a: item.querySelector('.no-a')?.value ?? null,
                b: item.querySelector('.no-b')?.value ?? null,
                c: item.querySelector('.no-c')?.value ?? null,
                d: item.querySelector('.no-d')?.value ?? null
            },
            valor: item.querySelector('.val-input:not(.val-input-dc):not(.val-input-mod):not(.val-input-fase):not(.val-input-amp):not(.val-input-alpha):not(.val-input-ic)')?.value ?? null,
            valorDc: item.querySelector('.val-input-dc')?.value ?? null,
            valorMod: item.querySelector('.val-input-mod')?.value ?? null,
            valorFase: item.querySelector('.val-input-fase')?.value ?? null,
            valorAmp: item.querySelector('.val-input-amp')?.value ?? null,
            laplaceTipo: item.querySelector('.val-input-laplace')?.value ?? null,
            laplaceAlpha: item.querySelector('.val-input-alpha')?.value ?? null,
            condicaoInicial: item.querySelector('.val-input-ic')?.value ?? null,
            alvo: item.querySelector('.alvo-comp')?.value ?? null,
            seriesMeta
        });
    });

    return {
        version: _STATE_VERSION,
        timestamp: Date.now(),
        modo: getModoSimulacao(),
        frequencia: document.getElementById('inputFrequenciaAc')?.value || '60',
        convencaoSeno: getConvencaoTemporal(),
        componentes
    };
}

let _saveDebounceTimer = null;
/**
 * Salva o estado atual no localStorage com debounce de 500ms.
 * Se não houver componentes, remove a chave (em vez de salvar lista vazia).
 */
function salvarEstadoLocal() {
    if (_saveDebounceTimer) clearTimeout(_saveDebounceTimer);
    _saveDebounceTimer = setTimeout(() => {
        try {
            const state = coletarEstadoCompleto();
            if (!state.componentes.length) {
                localStorage.removeItem(_STORAGE_KEY_CIRCUITO);
                return;
            }
            localStorage.setItem(_STORAGE_KEY_CIRCUITO, JSON.stringify(state));
        } catch (e) { /* localStorage cheio/desabilitado: falha silenciosa */ }
    }, 500);
}

function lerEstadoSalvo() {
    try {
        const raw = localStorage.getItem(_STORAGE_KEY_CIRCUITO);
        if (!raw) return null;
        const state = JSON.parse(raw);
        if (!state || state.version !== _STATE_VERSION) return null;
        if (!Array.isArray(state.componentes) || !state.componentes.length) return null;
        return state;
    } catch (e) { return null; }
}

function descartarEstadoSalvo() {
    try { localStorage.removeItem(_STORAGE_KEY_CIRCUITO); }
    catch (e) { /* ignore */ }
}

/**
 * Recria todos os componentes a partir de um estado serializado.
 * Restaura também os metadados de inserção em série (para que a função
 * de splice/restore na deleção continue funcionando).
 *
 * @param {Object} state - Estado lido via lerEstadoSalvo().
 */
function restaurarEstadoSalvo(state) {
    if (!state || !Array.isArray(state.componentes)) return;

    limparTudo();

    definirModoSimulacao(state.modo === 'AC' || state.modo === 'S' ? state.modo : 'DC');
    const freqEl = document.getElementById('inputFrequenciaAc');
    if (freqEl && state.frequencia != null) freqEl.value = state.frequencia;

    // FASE 5.1: restaura convenção temporal cos/sen, se presente
    if (state.convencaoSeno === 'sen' || state.convencaoSeno === 'cos') {
        const radio = document.querySelector(`input[name="convencaoSeno"][value="${state.convencaoSeno}"]`);
        if (radio) {
            radio.checked = true;
            sincronizarConvencaoTemporal();
        }
    }

    state.componentes.forEach(comp => {
        const nos = [parseInt(comp.nos.a, 10), parseInt(comp.nos.b, 10)];
        if (comp.tipo === 'VCVS' || comp.tipo === 'VCCS' || comp.tipo === 'Transformer') {
            nos.push(parseInt(comp.nos.c, 10), parseInt(comp.nos.d, 10));
        }

        let valArg = null;
        if (comp.tipo === 'VoltageSource' || comp.tipo === 'CurrentSource') {
            valArg = state.modo === 'AC' ? comp.valorMod : comp.valorDc;
        } else {
            valArg = comp.valor;
        }

        add(comp.tipo, comp.nome, nos, valArg, comp.alvo);

        const li = document.getElementById('listaComponentes').lastElementChild;
        if (!li) return;

        if (comp.tipo === 'VoltageSource' || comp.tipo === 'CurrentSource') {
            const dcEl = li.querySelector('.val-input-dc');
            const modEl = li.querySelector('.val-input-mod');
            const faseEl = li.querySelector('.val-input-fase');
            if (dcEl && comp.valorDc != null) dcEl.value = comp.valorDc;
            if (modEl && comp.valorMod != null) modEl.value = comp.valorMod;
            if (faseEl && comp.valorFase != null) faseEl.value = comp.valorFase;
            const ampEl = li.querySelector('.val-input-amp');
            const alphaEl = li.querySelector('.val-input-alpha');
            const lapEl = li.querySelector('.val-input-laplace');
            if (ampEl && comp.valorAmp != null) ampEl.value = comp.valorAmp;
            if (alphaEl && comp.laplaceAlpha != null) alphaEl.value = comp.laplaceAlpha;
            if (lapEl && comp.laplaceTipo) lapEl.value = comp.laplaceTipo;
            ligarCamposDominioS(li);
        }

        const icEl = li.querySelector('.val-input-ic');
        if (icEl && comp.condicaoInicial != null) icEl.value = comp.condicaoInicial;

        if (comp.uid) li.dataset.uid = comp.uid;

        if (comp.seriesMeta) {
            li.dataset._pendingSeriesRefUid = comp.seriesMeta.refUid;
            if (comp.seriesMeta.side) li.dataset._pendingSeriesSide = comp.seriesMeta.side;
            if (comp.seriesMeta.oldValue != null) li.dataset._pendingSeriesOldValue = comp.seriesMeta.oldValue;
            if (comp.seriesMeta.newNode != null) li.dataset._pendingSeriesNewNode = comp.seriesMeta.newNode;
        }
    });

    document.querySelectorAll('.comp-item').forEach(li => {
        if (li.dataset._pendingSeriesRefUid) {
            li.dataset.seriesRefUid = li.dataset._pendingSeriesRefUid;
            li.dataset.seriesSide = li.dataset._pendingSeriesSide || '';
            li.dataset.seriesOldValue = li.dataset._pendingSeriesOldValue || '';
            li.dataset.seriesNewNode = li.dataset._pendingSeriesNewNode || '';
            delete li.dataset._pendingSeriesRefUid;
            delete li.dataset._pendingSeriesSide;
            delete li.dataset._pendingSeriesOldValue;
            delete li.dataset._pendingSeriesNewNode;
        }
    });
}

function mostrarBannerRestauracao(state) {
    const banner = document.getElementById('bannerRestaurarCircuito');
    if (!banner || !state) return;
    const dt = new Date(state.timestamp || Date.now());
    const dataFmt = dt.toLocaleDateString('pt-BR') + ' às ' + dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const n = state.componentes.length;
    const compTexto = n === 1 ? '1 componente' : n + ' componentes';
    const msgEl = banner.querySelector('.banner-msg');
    if (msgEl) {
        msgEl.innerHTML = `Encontramos um circuito salvo automaticamente (<strong>${compTexto}</strong>, ${escapeXml(dataFmt)}).`;
    }
    banner.hidden = false;
}

function escondeBannerRestauracao() {
    const banner = document.getElementById('bannerRestaurarCircuito');
    if (banner) banner.hidden = true;
}

function onRestaurarCircuitoClick() {
    const state = lerEstadoSalvo();
    if (state) restaurarEstadoSalvo(state);
    escondeBannerRestauracao();
}

function onDescartarCircuitoClick() {
    descartarEstadoSalvo();
    escondeBannerRestauracao();
}

/* ---------- Exportação SVG / PNG ---------- */

const _CSS_VARS_PARA_EXPORT = [
    '--esq-stroke', '--esq-wire', '--esq-node-fill', '--esq-node-stroke',
    '--esq-gnd', '--esq-bg', '--esq-label-name', '--esq-label-val', '--esq-ctrl',
    '--text-primary', '--text-title'
];

function resolverVariaveisCss() {
    const cs = getComputedStyle(document.documentElement);
    const out = {};
    _CSS_VARS_PARA_EXPORT.forEach(v => {
        out[v] = (cs.getPropertyValue(v) || '').trim() || '#000000';
    });
    return out;
}

function exportarSvgString() {
    const svgEl = document.querySelector('#esquematicoWrap svg');
    if (!svgEl) return null;
    const clone = svgEl.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    const vars = resolverVariaveisCss();
    const vb = (clone.getAttribute('viewBox') || '0 0 600 400').split(/\s+/).map(Number);
    const widthVB = vb[2] || 600;
    const heightVB = vb[3] || 400;
    clone.setAttribute('width', widthVB);
    clone.setAttribute('height', heightVB);

    const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    styleEl.textContent = `
        .esq-label--name { font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-weight: 700; font-size: 12px; fill: ${vars['--esq-label-name']}; paint-order: stroke; stroke: ${vars['--esq-bg']}; stroke-width: 3px; stroke-linejoin: round; }
        .esq-label--val  { font-family: 'Courier New', monospace; font-weight: 500; font-size: 11px; fill: ${vars['--esq-label-val']}; paint-order: stroke; stroke: ${vars['--esq-bg']}; stroke-width: 3px; stroke-linejoin: round; }
        .esq-label--node { font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-weight: 700; font-size: 11px; fill: #ffffff; text-anchor: middle; dominant-baseline: central; }
        .esq-label--ctrl { font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-weight: 600; font-size: 10px; fill: ${vars['--esq-ctrl']}; font-style: italic; paint-order: stroke; stroke: ${vars['--esq-bg']}; stroke-width: 3px; stroke-linejoin: round; }
    `;
    clone.insertBefore(styleEl, clone.firstChild);

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', 0);
    rect.setAttribute('y', 0);
    rect.setAttribute('width', widthVB);
    rect.setAttribute('height', heightVB);
    rect.setAttribute('fill', vars['--esq-bg']);
    clone.insertBefore(rect, styleEl.nextSibling);

    let str = new XMLSerializer().serializeToString(clone);
    Object.keys(vars).forEach(v => {
        const safe = v.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const re = new RegExp('var\\(\\s*' + safe + '\\s*\\)', 'g');
        str = str.replace(re, vars[v]);
    });
    return { svg: str, width: widthVB, height: heightVB };
}

function nomeArquivoExport(ext) {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `esquematico-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${ext}`;
}

function baixarBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function baixarEsquematicoSvg() {
    const out = exportarSvgString();
    if (!out) { alert('Adicione componentes para gerar o esquemático.'); return; }
    const blob = new Blob([out.svg], { type: 'image/svg+xml;charset=utf-8' });
    baixarBlob(blob, nomeArquivoExport('svg'));
}

function baixarEsquematicoPng() {
    const out = exportarSvgString();
    if (!out) { alert('Adicione componentes para gerar o esquemático.'); return; }
    const scale = 2;
    // data: cabe em img-src. blob: seria bloqueado pela CSP e o PNG não saía.
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out.svg);
    const img = new Image();
    img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(out.width * scale);
        canvas.height = Math.round(out.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(b => {
            if (b) baixarBlob(b, nomeArquivoExport('png'));
            else alert('Falha ao gerar o PNG.');
        }, 'image/png');
    };
    img.onerror = () => {
        alert('Falha ao gerar o PNG. Use o SVG.');
    };
    img.src = url;
}

/* ============================================================
 * FASE 4 — Acessibilidade: atalhos, tooltips inline, validações
 * Não interfere na lógica de simulação nem no contrato JSON.
 * ============================================================ */

/**
 * Tabela de tooltips por classe de input. O atributo `title` nativo
 * fornece o hint quando o usuário passa o mouse sobre o campo.
 */
const _TOOLTIPS = {
    'no-a': 'Nó positivo (terminal A). Use 0 para terra (GND).',
    'no-b': 'Nó negativo (terminal B). Use 0 para terra (GND).',
    'no-c': 'Nó positivo do controle (entrada da fonte dependente).',
    'no-d': 'Nó negativo do controle (entrada da fonte dependente).',
    'val-input': 'Valor numérico. Aceita sufixos: k (10³), M (10⁶ — maiúsculo), m (10⁻³ — minúsculo), u (10⁻⁶), n (10⁻⁹), p (10⁻¹²).',
    'val-input-dc': 'Valor DC. Aceita sufixos k/M/m/u/n/p.',
    'val-input-mod': 'Módulo (amplitude) da fonte AC. Aceita sufixos k/M/m/u/n/p. Aceita também forma retangular: "3+4j" (matemática) ou "3+j4" (engenharia) — o campo Fase é calculado automaticamente.',
    'val-input-fase': 'Fase em graus. Pode ser negativa (ex: -30). Ignorada se o Módulo for digitado em forma retangular "a+bj" / "a+jb".',
    'val-input-ic': 'Condição inicial no modo s. Capacitor: v(0). Indutor: i(0). Número ou nome (ex.: v10, i0, 2*v10). Campo vazio bloqueia o envio.',
    'val-input-amp': 'Amplitude A da fonte no modo s. Número ou nome (ex.: v10). Degrau A·u(t) → A/s, impulso A·δ(t) → A, exponencial A·e^{−αt} → A/(s+α).',
    'val-input-laplace': 'Forma da fonte no modo s: degrau, impulso ou exponencial.',
    'val-input-alpha': 'Decaimento α de e^{−αt}. Número ou nome (ex.: alpha). Só entra na conta quando a forma é exponencial.',
    'nome-comp': 'Nome do componente. Deve ser único.',
    'alvo-comp': 'Nome do componente cuja corrente serve de referência. Deve existir na lista. No modo s, Alvo vazio ou inexistente bloqueia o envio.'
};

/**
 * Atribui `title` aos inputs do comp-item recém-criado, conforme a tabela
 * acima. Não sobrescreve titles previamente definidos.
 *
 * @param {HTMLLIElement} li
 */
function aplicarTooltipsComponente(li) {
    if (!li) return;
    Object.keys(_TOOLTIPS).forEach(cls => {
        li.querySelectorAll('.' + cls).forEach(el => {
            if (!el.title) el.title = _TOOLTIPS[cls];
        });
    });
}

/**
 * FASE 5.2.1 — Detecta malhas eletricamente isoladas do GND usando Union-Find
 * sobre o grafo do circuito.
 *
 * Regra de conectividade elétrica (importante para trafos):
 *  - Resistor / Capacitor / Indutor / VoltageSource / CurrentSource:
 *      conecta no-a ↔ no-b
 *  - VCVS / VCCS / CCVS / CCCS: conecta apenas a saída (no-a ↔ no-b);
 *      a entrada (sense, no-c/no-d, ou Alvo) é alta impedância e NÃO
 *      cria caminho elétrico
 *  - Transformer (ideal): conecta primário (no-a ↔ no-b) E secundário
 *      (no-c ↔ no-d) como duas componentes conexas SEPARADAS — é o ponto
 *      central do isolamento galvânico e a razão pela qual o secundário
 *      flutuante gera sistema MNA singular.
 *
 * Retorna um array de "ilhas", cada uma com:
 *   - nos: array de números, os nós eletricamente conectados entre si
 *           e desconectados do GND
 *   - componentesInternos: array de elementos DOM .comp-item que estão
 *           ENTEIRAMENTE dentro da ilha (todos os seus nós no conjunto).
 *           Componentes "fronteira" (parte na ilha, parte no GND-side)
 *           — tipicamente o próprio trafo — não são marcados como erro
 *           porque são justamente quem causa o isolamento, não vítimas.
 *
 * @param {Element[]} items
 * @returns {Array<{nos:number[], componentesInternos:Element[]}>}
 */
function detectarIlhasIsoladas(items) {
    const parent = new Map();
    const rank = new Map();
    const ensure = (n) => {
        if (!parent.has(n)) { parent.set(n, n); rank.set(n, 0); }
    };
    const find = (n) => {
        let r = n;
        while (parent.get(r) !== r) r = parent.get(r);
        let x = n;
        while (parent.get(x) !== r) {
            const next = parent.get(x);
            parent.set(x, r);
            x = next;
        }
        return r;
    };
    const union = (a, b) => {
        ensure(a); ensure(b);
        const ra = find(a), rb = find(b);
        if (ra === rb) return;
        const sa = rank.get(ra), sb = rank.get(rb);
        if (sa < sb) parent.set(ra, rb);
        else if (sa > sb) parent.set(rb, ra);
        else { parent.set(rb, ra); rank.set(ra, sa + 1); }
    };

    const itemNos = new Map();
    items.forEach(it => {
        const tipo = it.dataset.tipo;
        const a = parseInt(it.querySelector('.no-a')?.value, 10);
        const b = parseInt(it.querySelector('.no-b')?.value, 10);
        const c = parseInt(it.querySelector('.no-c')?.value, 10);
        const d = parseInt(it.querySelector('.no-d')?.value, 10);

        const meus = [];
        if (Number.isFinite(a)) meus.push(a);
        if (Number.isFinite(b)) meus.push(b);
        if (tipo === 'Transformer') {
            if (Number.isFinite(c)) meus.push(c);
            if (Number.isFinite(d)) meus.push(d);
        }
        if (meus.length) itemNos.set(it, meus);

        if (Number.isFinite(a) && Number.isFinite(b)) union(a, b);
        if (tipo === 'Transformer'
            && Number.isFinite(c) && Number.isFinite(d)) {
            union(c, d);
        }
    });

    if (!parent.size) return [];

    const grupos = new Map();
    parent.forEach((_, n) => {
        const r = find(n);
        if (!grupos.has(r)) grupos.set(r, new Set());
        grupos.get(r).add(n);
    });

    const rGnd = parent.has(0) ? find(0) : null;
    const ilhas = [];
    grupos.forEach((nos, r) => {
        if (r === rGnd) return;
        const nosArr = Array.from(nos).sort((x, y) => x - y);
        const setNos = new Set(nosArr);
        const componentesInternos = [];
        itemNos.forEach((meus, it) => {
            if (meus.every(n => setNos.has(n))) componentesInternos.push(it);
        });
        ilhas.push({ nos: nosArr, componentesInternos });
    });
    return ilhas;
}

/**
 * Valida topologia em tempo real e marca visualmente os componentes
 * problemáticos. Emite avisos (amarelo) e erros (vermelho) no painel
 * #painelAvisosTopologia.
 *
 * Checagens:
 *  - Nomes duplicados (erro)
 *  - Curto-circuito interno (nA === nB) — erro, ou aviso se ambos == 0
 *  - CCVS/CCCS com Alvo vazio ou apontando para nome inexistente (erro)
 *  - Transformer com 4 nós válidos, primário/secundário distintos, razão
 *    válida e positiva (erro)
 *  - Nó isolado (grau 1 no grafo completo, exceto GND) — aviso
 *  - Ilha eletricamente isolada do GND (típica de secundário de trafo
 *    sem aterramento) — erro
 */
function validarTopologia() {
    const painel = document.getElementById('painelAvisosTopologia');
    if (!painel) return;
    const items = Array.from(document.querySelectorAll('.comp-item'));
    items.forEach(it => it.classList.remove('has-error', 'has-warning'));

    const erros = [];
    const avisos = [];

    const seen = new Map();
    items.forEach(it => {
        const nome = (it.querySelector('.nome-comp')?.value || '').trim();
        if (!nome) return;
        if (seen.has(nome)) {
            erros.push(`Nome duplicado: <code>${escapeXml(nome)}</code>`);
            it.classList.add('has-error');
            seen.get(nome).classList.add('has-error');
        } else {
            seen.set(nome, it);
        }
    });

    items.forEach(it => {
        const a = parseInt(it.querySelector('.no-a')?.value, 10);
        const b = parseInt(it.querySelector('.no-b')?.value, 10);
        if (!Number.isFinite(a) || !Number.isFinite(b)) return;
        if (a !== b) return;
        const nome = (it.querySelector('.nome-comp')?.value || '?').trim();
        if (a === 0) {
            avisos.push(`<code>${escapeXml(nome)}</code> tem ambos os terminais no GND (sem efeito no circuito).`);
            it.classList.add('has-warning');
        } else {
            erros.push(`<code>${escapeXml(nome)}</code> tem terminais idênticos (curto interno no nó ${a}).`);
            it.classList.add('has-error');
        }
    });

    items.forEach(it => {
        const tipo = it.dataset.tipo;
        if (tipo !== 'CCVS' && tipo !== 'CCCS') return;
        const alvoEl = it.querySelector('.alvo-comp');
        const alvo = alvoEl ? alvoEl.value.trim() : '';
        const nome = (it.querySelector('.nome-comp')?.value || '?').trim();
        if (!alvo) {
            erros.push(`<code>${escapeXml(nome)}</code> está sem o componente de <em>Alvo</em> (corrente de referência).`);
            it.classList.add('has-error');
            return;
        }
        const existe = items.some(o => o !== it && (o.querySelector('.nome-comp')?.value || '').trim() === alvo);
        if (!existe) {
            erros.push(`<code>${escapeXml(nome)}</code> referencia <code>${escapeXml(alvo)}</code>, mas esse componente não existe.`);
            it.classList.add('has-error');
        }
    });

    // FASE 5.2: validações específicas para Transformer
    items.forEach(it => {
        if (it.dataset.tipo !== 'Transformer') return;
        const nome = (it.querySelector('.nome-comp')?.value || '?').trim();
        const a = parseInt(it.querySelector('.no-a')?.value, 10);
        const b = parseInt(it.querySelector('.no-b')?.value, 10);
        const c = parseInt(it.querySelector('.no-c')?.value, 10);
        const d = parseInt(it.querySelector('.no-d')?.value, 10);
        const nosOk = [a, b, c, d].every(Number.isFinite);
        if (!nosOk) {
            erros.push(`<code>${escapeXml(nome)}</code> (trafo) tem algum nó vazio ou inválido.`);
            it.classList.add('has-error');
            return;
        }
        if (a === b) {
            erros.push(`<code>${escapeXml(nome)}</code>: terminais do primário não podem ser iguais.`);
            it.classList.add('has-error');
        }
        if (c === d) {
            erros.push(`<code>${escapeXml(nome)}</code>: terminais do secundário não podem ser iguais.`);
            it.classList.add('has-error');
        }
        const valEl = it.querySelector('.val-input');
        const raz = valEl ? valEl.value.trim() : '';
        if (normalizarRazaoTrafo(raz) == null) {
            erros.push(`<code>${escapeXml(nome)}</code> tem razão inválida (use formatos como <code>1:2</code>, <code>1/2</code>, <code>0.5</code> ou <code>2</code>; deve ser positiva).`);
            it.classList.add('has-error');
        }
    });

    const nodeUsages = new Map();
    items.forEach(it => {
        ['no-a', 'no-b', 'no-c', 'no-d'].forEach(cls => {
            const el = it.querySelector('.' + cls);
            if (!el) return;
            const n = parseInt(el.value, 10);
            if (!Number.isFinite(n)) return;
            if (!nodeUsages.has(n)) nodeUsages.set(n, []);
            nodeUsages.get(n).push(it);
        });
    });
    nodeUsages.forEach((usages, node) => {
        if (node === 0) return;
        if (usages.length === 1) {
            const it = usages[0];
            const nome = (it.querySelector('.nome-comp')?.value || '?').trim();
            avisos.push(`Nó <code>${node}</code> só aparece em <code>${escapeXml(nome)}</code> (sem fechamento de malha).`);
            it.classList.add('has-warning');
        }
    });

    // FASE 5.2.1 — Ilhas eletricamente isoladas do GND.
    //
    // Trafos ideais isolam galvanicamente primário e secundário: se o secundário
    // (ou qualquer outro grupo de nós) ficar sem caminho condutivo até o nó 0,
    // o sistema MNA é matematicamente singular (infinitas soluções, todas
    // diferentes por uma constante de offset DC livre). O Wolfram detecta isso
    // e devolve "Falha na resolução da matriz" — uma mensagem opaca para o
    // usuário, que não sabe que precisa aterrar o secundário.
    //
    // Aqui rodamos um Union-Find sobre o grafo elétrico para detectar essas
    // ilhas e oferecer uma mensagem pedagógica antes mesmo do submit.
    detectarIlhasIsoladas(items).forEach(({ nos, componentesInternos }) => {
        const lista = nos.map(n => `<code>${n}</code>`).join(', ');
        erros.push(
            `Malha eletricamente isolada do GND (nó${nos.length > 1 ? 's' : ''} ${lista}). ` +
            `Em circuitos com trafo ideal, o secundário precisa de uma referência de ` +
            `terra: conecte um dos seus nós ao nó <code>0</code> (GND).`
        );
        componentesInternos.forEach(it => it.classList.add('has-error'));
    });

    if (!erros.length && !avisos.length) {
        painel.hidden = true;
        painel.innerHTML = '';
        delete painel.dataset.severity;
        return;
    }

    painel.dataset.severity = erros.length ? 'error' : 'warning';
    let html = '';
    if (erros.length) {
        html += `<h4>${erros.length} erro(s) detectado(s)</h4><ul>`
            + erros.map(e => `<li>${e}</li>`).join('') + '</ul>';
    }
    if (avisos.length) {
        const sep = erros.length ? 'style="margin-top:8px"' : '';
        html += `<h4 ${sep}>${avisos.length} aviso(s)</h4><ul>`
            + avisos.map(a => `<li>${a}</li>`).join('') + '</ul>';
    }
    painel.innerHTML = html;
    painel.hidden = false;
}

/**
 * Instala atalhos globais de teclado:
 *  - Ctrl+Enter (ou Cmd+Enter no macOS): aciona "Resolução do Circuito".
 */
function setupAtalhosTeclado() {
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            const btn = document.getElementById('btnAnalisarCompleto');
            if (btn) {
                e.preventDefault();
                btn.click();
            }
        }
    });
}

/**
 * Alterna entre modo claro e escuro
 */
function toggleDarkMode() {
    const body = document.body;
    const switchElement = document.getElementById('darkModeSwitch');
    
    if (switchElement.checked) {
        body.classList.add('dark-mode');
        localStorage.setItem('darkMode', 'enabled');
    } else {
        body.classList.remove('dark-mode');
        localStorage.setItem('darkMode', 'disabled');
    }
}

/* ============================================================
 * FASE 6 — Biblioteca de exemplos personalizados (localStorage)
 * ============================================================
 * Estrutura serializada:
 *   [ { nome: "Filtro RC", state: <coletarEstadoCompleto()> }, ... ]
 *
 * O `state` reaproveita exatamente o formato do autosave (versão,
 * componentes, modo DC/AC, frequência, convenção temporal). Assim
 * o restaurarEstadoSalvo() já lida com fase, freq e tudo mais.
 */
const _LIB_CUSTOM_KEY = 'simulador-circuitos:biblioteca-custom';

function _lerBibliotecaCustom() {
    try {
        const raw = localStorage.getItem(_LIB_CUSTOM_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
}

function _salvarBibliotecaCustom(arr) {
    try { localStorage.setItem(_LIB_CUSTOM_KEY, JSON.stringify(arr)); }
    catch (_) {
        alert('Não foi possível salvar — armazenamento local cheio ou desabilitado.');
    }
}

function _popularBibliotecaCustomDropdown() {
    const grupo = document.getElementById('exemplosCustomGroup');
    if (!grupo) return;
    const lib = _lerBibliotecaCustom();
    grupo.innerHTML = '';
    if (!lib.length) {
        grupo.hidden = true;
        return;
    }
    grupo.hidden = false;
    lib.forEach((entry, idx) => {
        const opt = document.createElement('option');
        opt.value = `custom:${idx}`;
        const ts = entry.state && entry.state.timestamp
            ? new Date(entry.state.timestamp).toLocaleDateString('pt-BR')
            : '';
        opt.textContent = ts ? `${entry.nome} (${ts})` : entry.nome;
        grupo.appendChild(opt);
    });
}

function salvarCircuitoComoExemplo() {
    const state = coletarEstadoCompleto();
    if (!state.componentes.length) {
        alert('Adicione pelo menos um componente antes de salvar como exemplo.');
        return;
    }

    const lib = _lerBibliotecaCustom();
    const nomesExistentes = new Set(lib.map(e => (e.nome || '').toLowerCase()));

    let nome = prompt('Nome para este exemplo:', `Meu circuito ${lib.length + 1}`);
    if (nome == null) return;
    nome = String(nome).trim();
    if (!nome) {
        alert('Nome não pode ficar vazio.');
        return;
    }
    if (nome.length > 50) nome = nome.slice(0, 50);

    if (nomesExistentes.has(nome.toLowerCase())) {
        if (!confirm(`Já existe um exemplo chamado "${nome}". Sobrescrever?`)) return;
        const idxExistente = lib.findIndex(e => (e.nome || '').toLowerCase() === nome.toLowerCase());
        if (idxExistente >= 0) lib.splice(idxExistente, 1);
    }

    lib.push({ nome, state });
    _salvarBibliotecaCustom(lib);
    _popularBibliotecaCustomDropdown();

    // Seleciona o recém-salvo no dropdown para feedback visual
    const select = document.getElementById('exemplosSelect');
    if (select) {
        select.value = `custom:${lib.length - 1}`;
        _atualizarBotaoApagarExemplo();
    }
}

function removerExemploCustomSelecionado() {
    const select = document.getElementById('exemplosSelect');
    if (!select) return;
    const ch = String(select.value || '').trim();
    if (!ch.startsWith('custom:')) return;
    const idx = parseInt(ch.slice('custom:'.length), 10);
    const lib = _lerBibliotecaCustom();
    if (!Number.isFinite(idx) || idx < 0 || idx >= lib.length) return;

    const entry = lib[idx];
    if (!confirm(`Apagar o exemplo "${entry.nome}"? Esta ação não pode ser desfeita.`)) return;

    lib.splice(idx, 1);
    _salvarBibliotecaCustom(lib);
    _popularBibliotecaCustomDropdown();
    select.value = '';
    _atualizarBotaoApagarExemplo();
}

function _atualizarBotaoApagarExemplo() {
    const select = document.getElementById('exemplosSelect');
    const btn = document.getElementById('btnRemoverExemplo');
    if (!select || !btn) return;
    btn.hidden = !String(select.value || '').startsWith('custom:');
}

const CHAVES_LOCAL_STORAGE = [
    'simModo',
    'simModoAc',
    'darkMode',
    'simConvencaoSeno',
    'simAjudaConvencoesOpen',
    'circuitoSalvo',
    'simulador-circuitos:ondas-toggles',
    'simulador-circuitos:fasor-toggles',
    'simulador-circuitos:biblioteca-custom',
    'simulador-circuitos:placa'
];

function apagarDadosDesteNavegador() {
    const ok = confirm('Apagar os dados deste site neste navegador? Isso remove o circuito salvo, a placa, os exemplos pessoais, o tema e as preferências.');
    if (!ok) return;
    try {
        CHAVES_LOCAL_STORAGE.forEach(chave => localStorage.removeItem(chave));
    } catch (e) { /* armazenamento indisponível */ }
    location.reload();
}

document.addEventListener('DOMContentLoaded', function() {
    const darkMode = localStorage.getItem('darkMode');
    const switchElement = document.getElementById('darkModeSwitch');

    if (darkMode === 'enabled') {
        document.body.classList.add('dark-mode');
        if (switchElement) {
            switchElement.checked = true;
        }
    }
    if (switchElement) switchElement.addEventListener('change', toggleDarkMode);

    const btnRestaurar = document.getElementById('btnRestaurarCircuito');
    if (btnRestaurar) btnRestaurar.addEventListener('click', onRestaurarCircuitoClick);
    const btnDescartar = document.getElementById('btnDescartarCircuito');
    if (btnDescartar) btnDescartar.addEventListener('click', onDescartarCircuitoClick);

    document.querySelectorAll('button[data-add]').forEach(btn => {
        btn.addEventListener('click', () => add(btn.dataset.add));
    });
    const btnDep = document.getElementById('btnAddDependente');
    if (btnDep) {
        btnDep.addEventListener('click', () => {
            const sel = document.getElementById('selectTipoDependente');
            if (sel) add(sel.value);
        });
    }
    const btnCalc = document.getElementById('btnAnalisarCompleto');
    if (btnCalc) btnCalc.addEventListener('click', () => calcular());
    const btnRenumerar = document.getElementById('btnRenumerarNos');
    if (btnRenumerar) btnRenumerar.addEventListener('click', () => renumerarNos());
    const btnLimpar = document.getElementById('btnLimparTudo');
    if (btnLimpar) {
        btnLimpar.addEventListener('click', () => {
            limparTudo();
            if (window.Placa && typeof window.Placa.limpar === 'function') window.Placa.limpar();
        });
    }
    const btnSvg = document.getElementById('btnBaixarSvg');
    if (btnSvg) btnSvg.addEventListener('click', () => baixarEsquematicoSvg());
    const btnPng = document.getElementById('btnBaixarPng');
    if (btnPng) btnPng.addEventListener('click', () => baixarEsquematicoPng());
    const btnApagarDados = document.getElementById('btnApagarDadosLocais');
    if (btnApagarDados) btnApagarDados.addEventListener('click', apagarDadosDesteNavegador);
    const btnSalvarExemplo = document.getElementById('btnSalvarExemplo');
    if (btnSalvarExemplo) btnSalvarExemplo.addEventListener('click', () => salvarCircuitoComoExemplo());
    const btnRemoverExemplo = document.getElementById('btnRemoverExemplo');
    if (btnRemoverExemplo) btnRemoverExemplo.addEventListener('click', () => removerExemploCustomSelecionado());

    const listaComp = document.getElementById('listaComponentes');
    if (listaComp) {
        listaComp.addEventListener('click', (ev) => {
            const rel = ev.target.closest && ev.target.closest('.btn-relacionar');
            if (rel && listaComp.contains(rel)) {
                abrirDialogoRelacionar(rel.parentElement);
                return;
            }
            const del = ev.target.closest && ev.target.closest('.btn-del');
            if (del && listaComp.contains(del)) removerComponente(del.parentElement);
        });
    }

    try {
        let modoSalvo = localStorage.getItem('simModo');
        if (modoSalvo !== 'AC' && modoSalvo !== 'S' && modoSalvo !== 'DC') {
            modoSalvo = localStorage.getItem('simModoAc') === '1' ? 'AC' : 'DC';
        }
        definirModoSimulacao(modoSalvo);
    } catch (e) {
        definirModoSimulacao('DC');
    }
    document.querySelectorAll('.modo-sim-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            definirModoSimulacao(btn.dataset.modo);
            _mostrarToastModoAtual();
        });
    });
    const toggleAc = document.getElementById('toggleModoAc');
    if (toggleAc) {
        toggleAc.addEventListener('change', () => {
            if (document.body.dataset.modoSim === 'S') return;
            definirModoSimulacao(toggleAc.checked ? 'AC' : 'DC');
            _mostrarToastModoAtual();
        });
    }

    // FASE 5.1: restaura convenção temporal cos/sen do localStorage e
    // registra listeners para persistência + re-render do esquemático.
    try {
        const convSalva = localStorage.getItem('simConvencaoSeno');
        if (convSalva === 'sen' || convSalva === 'cos') {
            const radio = document.querySelector(`input[name="convencaoSeno"][value="${convSalva}"]`);
            if (radio) radio.checked = true;
        }
    } catch (e) { /* ignore */ }
    document.querySelectorAll('input[name="convencaoSeno"]').forEach(r => {
        r.addEventListener('change', sincronizarConvencaoTemporal);
    });

    setupOutputTabs();
    setupAjudaConvencoes();
    setupEsquematicoLive();
    setupDialogoRelacionar();
    setupAtalhosTeclado();
    aplicarTooltipsGlobais();

    // FASE 6 — popular dropdown de exemplos custom + listener para botão Apagar
    _popularBibliotecaCustomDropdown();
    const selectExemplos = document.getElementById('exemplosSelect');
    if (selectExemplos) {
        selectExemplos.addEventListener('change', () => {
            _atualizarBotaoApagarExemplo();
            carregarExemplo(selectExemplos.value);
        });
    }

    const estadoSalvo = lerEstadoSalvo();
    if (estadoSalvo) mostrarBannerRestauracao(estadoSalvo);
});

function aplicarTooltipsGlobais() {
    const freq = document.getElementById('inputFrequenciaAc');
    if (freq && !freq.title) freq.title = 'Frequência em Hz. Use 60 para rede brasileira, 50 para europeia.';
    const toggleAc = document.getElementById('toggleModoAc');
    if (toggleAc && !toggleAc.title) toggleAc.title = 'Alterna entre DC (corrente contínua) e AC (corrente alternada).';
    const btnAnalisar = document.getElementById('btnAnalisarCompleto');
    if (btnAnalisar) btnAnalisar.title = 'Resolve o circuito e abre a aba Resolução (atalho: Ctrl+Enter)';
    const radioCos = document.querySelector('input[name="convencaoSeno"][value="cos"]');
    if (radioCos && !radioCos.title) radioCos.title = 'V(t) = A·cos(ωt + φ). Convenção padrão de engenharia elétrica e análise fasorial.';
    const radioSen = document.querySelector('input[name="convencaoSeno"][value="sen"]');
    if (radioSen && !radioSen.title) radioSen.title = 'V(t) = A·sen(ωt + φ). Convenção comum em física geral. Os resultados são convertidos automaticamente.';
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        exemplos,
        circuitoExemploParaTopologia,
        buildEsquematicoFromTopologia,
        auditarEsquematico,
        organizarEquacoesMNA,
        formatarEquacaoMNA,
        parsePolar,
        formatarResultadoEng,
        drawSimbolo
    };
}
