/* MENTOR.EDU - ETAPA 12C - FILTROS DETALHES EXPORTACAO */
import {
    getTeacherClassrooms,
    getClassroomAttendanceSummary,
    getTeacherClassroomSummary,
    getTeacherStudentDifficulties,
    getTeacherStudentPerformance,
} from "../../api/teacher.js";

function escapeHtml(value = "") {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function asArray(value) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== "object") return [];

    for (const key of [
        "items",
        "data",
        "results",
        "students",
        "alunos",
        "turmas",
        "classrooms",
        "dificuldades",
    ]) {
        if (Array.isArray(value[key])) return value[key];
    }

    return [];
}

function firstNumber(source, keys) {
    if (!source || typeof source !== "object") return null;

    for (const key of keys) {
        const value = Number(source[key]);
        if (Number.isFinite(value)) return value;
    }

    return null;
}

function firstText(source, keys, fallback = "—") {
    if (!source || typeof source !== "object") return fallback;

    for (const key of keys) {
        const value = source[key];

        if (
            value === undefined
            || value === null
            || value === ""
        ) continue;

        if (typeof value === "object") {
            const nested =
                value.nome
                || value.name
                || value.turma
                || value.title;

            if (nested) return String(nested);
            continue;
        }

        return String(value);
    }

    return fallback;
}

function classroomId(item) {
    return String(
        item?.classroom_id
        ?? item?.turma_id
        ?? item?.id
        ?? ""
    );
}

function classroomName(item) {
    return firstText(
        item,
        ["turma", "nome", "name", "classroom_name", "class_name"],
        "Turma",
    );
}

function studentId(item) {
    return String(
        item?.student_id
        ?? item?.aluno_id
        ?? item?.user_id
        ?? item?.id
        ?? ""
    );
}

function studentName(item) {
    return firstText(
        item,
        ["student_name", "aluno", "nome", "name", "student"],
        "Aluno",
    );
}

function sameClass(item, selectedId, selectedName) {
    if (!item || typeof item !== "object") return true;

    const ids = [
        item.classroom_id,
        item.turma_id,
        item.class_id,
        item.classroom?.id,
        item.turma?.id,
    ]
        .filter(v => v !== undefined && v !== null)
        .map(String);

    if (ids.length) {
        return ids.includes(String(selectedId));
    }

    const names = [
        item.turma,
        item.classroom_name,
        item.class_name,
        item.classroom?.nome,
        item.classroom?.name,
    ]
        .filter(Boolean)
        .map(v => String(v).trim().toLowerCase());

    if (names.length && selectedName) {
        return names.includes(
            String(selectedName).trim().toLowerCase()
        );
    }

    // Se o endpoint não devolve turma, não exclui o dado.
    return true;
}

function average(values) {
    const valid = values.filter(Number.isFinite);

    if (!valid.length) return null;

    return valid.reduce(
        (sum, value) => sum + value,
        0,
    ) / valid.length;
}

function formatNumber(value, digits = 1) {
    if (!Number.isFinite(value)) return "—";

    return value.toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
}

function formatPercent(value) {
    if (!Number.isFinite(value)) return "—";

    return `${formatNumber(
        value,
        value % 1 ? 1 : 0,
    )}%`;
}

function performanceValue(item) {
    return firstNumber(item, [
        "media",
        "media_geral",
        "average",
        "score",
        "nota_media",
        "percentual",
        "performance",
    ]);
}

function attendanceValue(item) {
    return firstNumber(item, [
        "percentual_presenca",
        "presenca_percentual",
        "frequencia",
        "attendance_percent",
        "percentual",
        "percentage",
    ]);
}

function difficultyValue(item) {
    return firstNumber(item, [
        "dificuldade",
        "difficulty",
        "difficulty_score",
        "nivel",
        "percentual_erro",
        "error_rate",
    ]);
}

function difficultyLabel(item) {
    return firstText(
        item,
        [
            "conteudo",
            "assunto",
            "topic",
            "questao",
            "question",
            "disciplina",
            "subject",
        ],
        "Conteúdo",
    );
}

function metricCard(label, value, detail) {
    return `
        <article class="teacher-report-metric">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(value)}</strong>
            <small>${escapeHtml(detail)}</small>
        </article>
    `;
}

function compactSection({
    id,
    title,
    subtitle,
    summary,
    body,
}) {
    return `
        <section class="teacher-report-section">
            <div class="teacher-report-section__head">
                <div>
                    <h2>${escapeHtml(title)}</h2>
                    <p>${escapeHtml(subtitle)}</p>
                    ${
                        summary
                            ? `<strong class="teacher-report-section__summary">${escapeHtml(summary)}</strong>`
                            : ""
                    }
                </div>

                <button
                    type="button"
                    class="teacher-report-expand"
                    data-teacher-report-toggle="${escapeHtml(id)}"
                    aria-expanded="false"
                    aria-controls="${escapeHtml(id)}"
                >
                    <span>Ver mais</span>
                    <span aria-hidden="true">⌄</span>
                </button>
            </div>

            <div
                class="teacher-report-section__body"
                id="${escapeHtml(id)}"
                hidden
            >
                ${body}
            </div>
        </section>
    `;
}

async function safeLoad(loader) {
    try {
        return {
            ok: true,
            data: await loader(),
        };
    } catch (error) {
        console.warn(
            "[12B] módulo indisponível:",
            error?.message || error,
        );

        return {
            ok: false,
            data: null,
        };
    }
}

function deriveAttendanceSummary(raw, students) {
    const direct = firstNumber(raw, [
        "percentual_presenca",
        "presenca_media",
        "frequencia_media",
        "attendance_percent",
        "average_attendance",
        "percentual",
    ]);

    if (Number.isFinite(direct)) {
        return direct;
    }

    return average(
        students
            .map(attendanceValue)
            .filter(Number.isFinite)
    );
}

function deriveClassAverage(raw, students) {
    const direct = firstNumber(raw, [
        "media",
        "media_turma",
        "media_geral",
        "average",
        "average_score",
        "nota_media",
    ]);

    if (Number.isFinite(direct)) {
        return direct;
    }

    return average(
        students
            .map(performanceValue)
            .filter(Number.isFinite)
    );
}

function riskInfo(student) {
    const performance = performanceValue(student);
    const attendance = attendanceValue(student);

    let level = 0;
    const reasons = [];

    if (
        Number.isFinite(attendance)
        && attendance < 60
    ) {
        level += 2;
        reasons.push(
            `frequência ${formatPercent(attendance)}`
        );
    } else if (
        Number.isFinite(attendance)
        && attendance < 75
    ) {
        level += 1;
        reasons.push(
            `frequência ${formatPercent(attendance)}`
        );
    }

    if (
        Number.isFinite(performance)
        && performance < 5
    ) {
        level += 2;
        reasons.push(
            `média ${formatNumber(performance)}`
        );
    } else if (
        Number.isFinite(performance)
        && performance < 7
    ) {
        level += 1;
        reasons.push(
            `média ${formatNumber(performance)}`
        );
    }

    return {
        level,
        reasons,
    };
}

function studentRows(students) {
    if (!students.length) {
        return `
            <div class="teacher-report-empty">
                Nenhum aluno retornado para esta turma.
            </div>
        `;
    }

    const ordered = [...students].sort((a, b) => riskInfo(b).level - riskInfo(a).level);

    return ordered.slice(0, 50).map(student => {
        const performance = performanceValue(student);
        const attendance = attendanceValue(student);
        const risk = riskInfo(student);
        const riskKey = risk.level >= 3 ? "critical" : risk.level >= 1 ? "warning" : "ok";
        const riskLabel = riskKey === "critical" ? "Crítico" : riskKey === "warning" ? "Atenção" : "Regular";
        const name = studentName(student);

        return `
            <article class="teacher-report-student" data-teacher-student-row
                data-student-name="${escapeHtml(name.toLowerCase())}"
                data-risk="${escapeHtml(riskKey)}"
                data-export-name="${escapeHtml(name)}"
                data-export-average="${Number.isFinite(performance) ? escapeHtml(formatNumber(performance)) : ""}"
                data-export-attendance="${Number.isFinite(attendance) ? escapeHtml(formatPercent(attendance)) : ""}"
                data-export-status="${escapeHtml(riskLabel)}">
                <div class="teacher-report-student__main">
                    <div class="teacher-report-student__identity">
                        <strong>${escapeHtml(name)}</strong>
                        <span>${risk.reasons.length ? escapeHtml(risk.reasons.join(" · ")) : "Sem alerta pelos indicadores disponíveis"}</span>
                    </div>
                    <div class="teacher-report-student__metrics">
                        <span>Média<strong>${Number.isFinite(performance) ? formatNumber(performance) : "—"}</strong></span>
                        <span>Frequência<strong>${Number.isFinite(attendance) ? formatPercent(attendance) : "—"}</strong></span>
                        <span class="teacher-report-risk is-${riskKey}">${riskLabel}</span>
                        <button type="button" class="teacher-report-student__details-button" data-teacher-student-details aria-expanded="false">Detalhes</button>
                    </div>
                </div>
                <div class="teacher-report-student__details" data-teacher-student-details-panel hidden>
                    <div><span>Média disponível</span><strong>${Number.isFinite(performance) ? formatNumber(performance) : "Sem dado"}</strong></div>
                    <div><span>Frequência disponível</span><strong>${Number.isFinite(attendance) ? formatPercent(attendance) : "Sem dado"}</strong></div>
                    <div><span>Situação</span><strong>${escapeHtml(riskLabel)}</strong></div>
                    <div class="teacher-report-student__detail-reason"><span>Motivo da classificação</span><strong>${risk.reasons.length ? escapeHtml(risk.reasons.join(" · ")) : "Nenhum alerta pelos indicadores disponíveis"}</strong></div>
                </div>
            </article>
        `;
    }).join("");
}

function difficultyRows(items) {
    if (!items.length) {
        return `
            <div class="teacher-report-empty">
                Nenhuma dificuldade específica foi retornada para esta turma.
            </div>
        `;
    }

    return items
        .slice(0, 10)
        .map(item => {
            const value = difficultyValue(item);

            return `
                <article class="teacher-report-difficulty">
                    <div>
                        <strong>${escapeHtml(difficultyLabel(item))}</strong>
                        <span>
                            ${escapeHtml(
                                firstText(
                                    item,
                                    [
                                        "disciplina",
                                        "subject",
                                        "materia",
                                    ],
                                    "Indicador de dificuldade",
                                )
                            )}
                        </span>
                    </div>

                    <strong>
                        ${
                            Number.isFinite(value)
                                ? (
                                    value <= 5
                                        ? `${formatNumber(value)}/5`
                                        : formatPercent(value)
                                )
                                : "—"
                        }
                    </strong>
                </article>
            `;
        })
        .join("");
}

function bindInteractions(container, navigate) {
    function applyStudentFilters() {
        const search = (container.querySelector("[data-teacher-student-search]")?.value || "").trim().toLowerCase();
        const risk = container.querySelector("[data-teacher-student-risk]")?.value || "all";
        const rows = [...container.querySelectorAll("[data-teacher-student-row]")];
        let visible = 0;
        rows.forEach(row => {
            const show = (!search || (row.dataset.studentName || "").includes(search)) && (risk === "all" || row.dataset.risk === risk);
            row.hidden = !show;
            if (show) visible += 1;
        });
        const counter = container.querySelector("[data-teacher-student-count]");
        if (counter) counter.textContent = `${visible} ${visible === 1 ? "aluno exibido" : "alunos exibidos"}`;
    }

    container.querySelectorAll("[data-teacher-report-toggle]").forEach(button => {
        button.addEventListener("click", () => {
            const id = button.dataset.teacherReportToggle;
            const target = container.querySelector(`#${CSS.escape(id)}`);
            if (!target) return;
            const open = button.getAttribute("aria-expanded") === "true";
            button.setAttribute("aria-expanded", String(!open));
            target.hidden = open;
            const label = button.querySelector("span:first-child");
            if (label) label.textContent = open ? "Ver mais" : "Ver menos";
        });
    });

    container.querySelectorAll("[data-teacher-report-route]").forEach(button => {
        button.addEventListener("click", () => {
            const route = button.dataset.teacherReportRoute;
            if (route) navigate(route);
        });
    });

    container.querySelectorAll("[data-teacher-student-details]").forEach(button => {
        button.addEventListener("click", () => {
            const row = button.closest("[data-teacher-student-row]");
            const panel = row?.querySelector("[data-teacher-student-details-panel]");
            if (!panel) return;
            const open = button.getAttribute("aria-expanded") === "true";
            button.setAttribute("aria-expanded", String(!open));
            panel.hidden = open;
            button.textContent = open ? "Detalhes" : "Fechar";
        });
    });

    container.querySelector("[data-teacher-student-search]")?.addEventListener("input", applyStudentFilters);
    container.querySelector("[data-teacher-student-risk]")?.addEventListener("change", applyStudentFilters);
    container.querySelector("[data-teacher-student-clear]")?.addEventListener("click", () => {
        const search = container.querySelector("[data-teacher-student-search]");
        const risk = container.querySelector("[data-teacher-student-risk]");
        if (search) search.value = "";
        if (risk) risk.value = "all";
        applyStudentFilters();
    });

    container.querySelector("[data-teacher-report-csv]")?.addEventListener("click", () => {
        const rows = [...container.querySelectorAll("[data-teacher-student-row]")].filter(row => !row.hidden);
        const data = [["Aluno", "Media", "Frequencia", "Situacao"], ...rows.map(row => [
            row.dataset.exportName || "",
            row.dataset.exportAverage || "",
            row.dataset.exportAttendance || "",
            row.dataset.exportStatus || "",
        ])];
        const csv = data.map(cols => cols.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\r\n");
        const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const className = (container.querySelector("[data-teacher-report-selected-class]")?.textContent || "turma").trim().replace(/[^\w-]+/g, "_");
        link.href = url;
        link.download = `mentor-edu-relatorio-${className}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    });

    container.querySelector("[data-teacher-report-print]")?.addEventListener("click", () => {
        document.body.classList.add("teacher-report-printing");
        const cleanup = () => {
            document.body.classList.remove("teacher-report-printing");
            window.removeEventListener("afterprint", cleanup);
        };
        window.addEventListener("afterprint", cleanup);
        window.print();
        window.setTimeout(() => document.body.classList.remove("teacher-report-printing"), 2000);
    });

    applyStudentFilters();
}

async function renderClassReport({
    container,
    navigate,
    classrooms,
    selectedId,
}) {
    const selectedClass = classrooms.find(
        item => classroomId(item) === String(selectedId)
    );

    if (!selectedClass) return;

    const selectedName = classroomName(selectedClass);

    const [
        attendanceResult,
        classroomResult,
        performanceResult,
        difficultiesResult,
    ] = await Promise.all([
        safeLoad(
            () => getClassroomAttendanceSummary(selectedId)
        ),
        safeLoad(
            () => getTeacherClassroomSummary()
        ),
        safeLoad(
            () => getTeacherStudentPerformance()
        ),
        safeLoad(
            () => getTeacherStudentDifficulties()
        ),
    ]);

    const allPerformance = asArray(
        performanceResult.data
    );

    const allDifficulties = asArray(
        difficultiesResult.data
    );

    const classStudents = allPerformance.filter(
        item => sameClass(
            item,
            selectedId,
            selectedName,
        )
    );

    const classDifficulties = allDifficulties.filter(
        item => sameClass(
            item,
            selectedId,
            selectedName,
        )
    );

    const classroomSummaries = asArray(
        classroomResult.data
    );

    const classSummary = classroomSummaries.find(
        item => sameClass(
            item,
            selectedId,
            selectedName,
        )
    ) || (
        classroomResult.data
        && !Array.isArray(classroomResult.data)
            ? classroomResult.data
            : null
    );

    const attendancePercent = deriveAttendanceSummary(
        attendanceResult.data,
        classStudents,
    );

    const classAverage = deriveClassAverage(
        classSummary,
        classStudents,
    );

    const studentTotal =
        firstNumber(
            classSummary,
            [
                "total_alunos",
                "students",
                "student_count",
                "alunos",
            ],
        )
        ?? classStudents.length;

    const attendanceRecordCount = firstNumber(
        attendanceResult.data,
        [
            "total_aulas",
            "aulas_registradas",
            "total_registros",
            "registros",
            "lessons",
        ],
    );

    const hasStudents = (
        Number(studentTotal || 0) > 0
        || classStudents.length > 0
    );

    const hasAttendanceRecords = (
        Number.isFinite(attendanceRecordCount)
        && attendanceRecordCount > 0
    );

    const hasAttendanceEvidence = (
        hasStudents
        && (
            hasAttendanceRecords
            || classStudents.some(student =>
                Number.isFinite(attendanceValue(student))
            )
        )
    );

    const safeAttendancePercent = (
        hasAttendanceEvidence
        && Number.isFinite(attendancePercent)
    )
        ? attendancePercent
        : null;

    const hasPerformanceEvidence = (
        classStudents.length > 0
        || Number(studentTotal || 0) > 0
    );

    const safeClassAverage = (
        hasPerformanceEvidence
        && Number.isFinite(classAverage)
    )
        ? classAverage
        : null;

    const atRisk = classStudents.filter(
        student => riskInfo(student).level >= 1
    );

    const critical = classStudents.filter(
        student => riskInfo(student).level >= 3
    );

    const availableModules = [
        attendanceResult.ok,
        classroomResult.ok,
        performanceResult.ok,
        difficultiesResult.ok,
    ].filter(Boolean).length;

    const warning = availableModules < 4
        ? `
            <div class="teacher-report-warning">
                Alguns módulos não responderam agora.
                O relatório está mostrando apenas os dados disponíveis.
            </div>
        `
        : "";

    const attendanceExplanation = !hasStudents
        ? `
            <div class="teacher-report-info" role="status">
                <strong>Frequência em 0% porque não há alunos vinculados</strong>
                <p>
                    Esta turma ainda não possui alunos vinculados.
                    Por isso, não existem dados de presença para calcular a frequência.
                </p>
            </div>
        `
        : !hasAttendanceEvidence
            ? `
                <div class="teacher-report-info" role="status">
                    <strong>Frequência em 0% porque ainda não há registros</strong>
                    <p>
                        Há alunos na turma, mas nenhuma frequência foi registrada até o momento.
                        Assim que as presenças e faltas forem lançadas, o percentual será calculado.
                    </p>
                </div>
            `
            : "";

    const attendanceAlert = (
        hasAttendanceEvidence
        && Number.isFinite(attendancePercent)
        && attendancePercent < 60
    )
        ? `
            <div class="teacher-report-critical" role="alert">
                <strong>Frequência da turma em nível crítico</strong>
                <p>
                    A presença média está em
                    <strong>${formatPercent(attendancePercent)}</strong>.
                    Há risco pedagógico e de reprovação por faltas para
                    alunos com frequência insuficiente. Verifique os casos
                    individuais e as regras da instituição.
                </p>
            </div>
        `
        : "";

    const studentsBody = `
        <div class="teacher-report-student-tools">
            <label><span>Buscar aluno</span><input type="search" placeholder="Digite o nome..." data-teacher-student-search></label>
            <label><span>Situação</span><select data-teacher-student-risk><option value="all">Todos</option><option value="critical">Crítico</option><option value="warning">Atenção</option><option value="ok">Regular</option></select></label>
            <button type="button" data-teacher-student-clear>Limpar filtros</button>
            <strong data-teacher-student-count>${classStudents.length} ${classStudents.length === 1 ? "aluno exibido" : "alunos exibidos"}</strong>
        </div>
        <div class="teacher-report-student-list">
            ${studentRows(classStudents)}
        </div>

        <div class="teacher-report-actions">
            <span>
                Lista priorizada por média e frequência disponíveis.
            </span>

            <button
                type="button"
                data-teacher-report-route="analytics"
            >
                Abrir desempenho
            </button>
        </div>
    `;

    const attendanceBody = `
        <div class="teacher-report-stat-grid">
            <div>
                <span>Frequência média</span>
                <strong>
                    ${
                        Number.isFinite(safeAttendancePercent)
                            ? formatPercent(safeAttendancePercent)
                            : "—"
                    }
                </strong>
            </div>

            <div>
                <span>Alunos em atenção</span>
                <strong>${atRisk.length}</strong>
            </div>

            <div>
                <span>Casos críticos</span>
                <strong>${critical.length}</strong>
            </div>
        </div>

        <div class="teacher-report-actions">
            <span>
                Consulte o resumo completo para analisar registros
                e pendências da turma.
            </span>

            <button
                type="button"
                data-teacher-report-route="attendance-summary"
            >
                Abrir frequência
            </button>
        </div>
    `;

    const difficultiesBody = `
        <div class="teacher-report-difficulty-list">
            ${difficultyRows(classDifficulties)}
        </div>

        <div class="teacher-report-actions">
            <span>
                Conteúdos ou indicadores com dificuldade retornados
                pela análise existente.
            </span>

            <button
                type="button"
                data-teacher-report-route="analytics-difficulties"
            >
                Ver dificuldades
            </button>
        </div>
    `;

    container.innerHTML = `
        <section class="teacher-report">
            <header class="teacher-report-hero">
                <div>
                    <span class="teacher-report-eyebrow">
                        ETAPA 12B · ACOMPANHAMENTO PEDAGÓGICO
                    </span>

                    <h1>Relatório da turma</h1>

                    <p>
                        Visão integrada de desempenho,
                        frequência e alunos que precisam de atenção.
                    </p>
                </div>

                <div class="teacher-report-hero__actions">
                    <button type="button" data-teacher-report-csv class="teacher-report-secondary">Exportar CSV</button>

                    <button
                        type="button"
                        data-teacher-report-print
                        class="teacher-report-primary"
                    >
                        Gerar relatório
                    </button>
                </div>
            </header>

            <section class="teacher-report-filter">
                <label>
                    <span>Turma</span>
                    <select data-teacher-report-class>
                        ${classrooms.map(item => `
                            <option
                                value="${escapeHtml(classroomId(item))}"
                                ${
                                    classroomId(item) === String(selectedId)
                                        ? "selected"
                                        : ""
                                }
                            >
                                ${escapeHtml(classroomName(item))}
                            </option>
                        `).join("")}
                    </select>
                </label>

                <div>
                    <span>Turma selecionada</span>
                    <strong data-teacher-report-selected-class>${escapeHtml(selectedName)}</strong>
                </div>
            </section>

            ${warning}
            ${attendanceExplanation}
            ${attendanceAlert}

            <div class="teacher-report-metrics">
                ${metricCard(
                    "Média da turma",
                    Number.isFinite(safeClassAverage)
                        ? formatNumber(safeClassAverage)
                        : "—",
                    "Desempenho disponível",
                )}

                ${metricCard(
                    "Frequência média",
                    Number.isFinite(attendancePercent)
                        ? formatPercent(attendancePercent)
                        : "0%",
                    !hasStudents
                        ? "Sem alunos vinculados"
                        : !hasAttendanceEvidence
                            ? "Sem registros de frequência"
                            : "Presença registrada",
                )}

                ${metricCard(
                    "Alunos acompanhados",
                    String(studentTotal || 0),
                    "Na turma selecionada",
                )}

                ${metricCard(
                    "Alunos em atenção",
                    String(atRisk.length),
                    critical.length
                        ? `${critical.length} críticos`
                        : "Nenhum caso crítico",
                )}
            </div>

            ${compactSection({
                id: "teacher-report-students",
                title: "Alunos em acompanhamento",
                subtitle: "Visão individual por média e frequência.",
                summary:
                    atRisk.length
                        ? `${atRisk.length} alunos precisam de atenção`
                        : "Nenhum alerta pelos dados disponíveis",
                body: studentsBody,
            })}

            <div class="teacher-report-grid">
                ${compactSection({
                    id: "teacher-report-attendance",
                    title: "Frequência",
                    subtitle: "Situação geral da turma.",
                    summary:
                        Number.isFinite(safeAttendancePercent)
                            ? `Média: ${formatPercent(safeAttendancePercent)}`
                            : "Sem dados suficientes",
                    body: attendanceBody,
                })}

                ${compactSection({
                    id: "teacher-report-difficulties",
                    title: "Dificuldades",
                    subtitle: "Conteúdos que merecem acompanhamento.",
                    summary:
                        classDifficulties.length
                            ? `${classDifficulties.length} indicadores encontrados`
                            : "Nenhum indicador disponível",
                    body: difficultiesBody,
                })}
            </div>

            <footer class="teacher-report-footer">
                <span>
                    Dados consolidados das áreas já existentes no Mentor.Edu.
                </span>
                <span>
                    Etapa 12B · versão inicial
                </span>
            </footer>
        </section>
    `;

    bindInteractions(
        container,
        navigate,
    );

    container
        .querySelector("[data-teacher-report-class]")
        ?.addEventListener("change", async event => {
            container.innerHTML = `
                <div class="teacher-report-loading">
                    Atualizando relatório da turma...
                </div>
            `;

            await renderClassReport({
                container,
                navigate,
                classrooms,
                selectedId: event.target.value,
            });
        });
}

export async function renderTeacherReport(
    container,
    navigate,
) {
    const classroomResult = await safeLoad(
        () => getTeacherClassrooms()
    );

    const classrooms = asArray(
        classroomResult.data
    );

    if (!classrooms.length) {
        container.innerHTML = `
            <section class="teacher-report">
                <header class="teacher-report-hero">
                    <div>
                        <span class="teacher-report-eyebrow">
                            ETAPA 12B · ACOMPANHAMENTO PEDAGÓGICO
                        </span>
                        <h1>Relatório da turma</h1>
                        <p>
                            Visão integrada de desempenho e frequência.
                        </p>
                    </div>
                </header>

                <div class="teacher-report-empty">
                    Nenhuma turma vinculada foi encontrada para este professor.
                </div>
            </section>
        `;
        return;
    }

    await renderClassReport({
        container,
        navigate,
        classrooms,
        selectedId: classroomId(classrooms[0]),
    });
}
