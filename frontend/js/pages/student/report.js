/* MENTOR.EDU - ETAPA 12A V3 FINAL */
/* Base visual: 12A V2 */
import { api } from "../../api/client.js";

const REPORT_ENDPOINTS = {
    grades: "/grades/me",
    attendance: "/attendance/me/summary",
    assessments: "/assessments/summary/me",
    sessions: "/study-sessions/",
    reflections: "/mentor-ai/student/session-reflections-v10a",
    adaptive: "/mentor-ai/student/adaptive-study-v10c",
};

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
    for (const key of ["items", "data", "results", "registros", "notas", "sessoes"]) {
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
        if (value === null || value === undefined || value === "") continue;
        if (typeof value === "object") {
            const nested = value.nome || value.name || value.titulo || value.title;
            if (nested) return String(nested);
            continue;
        }
        return String(value);
    }
    return fallback;
}

function gradeValue(item) {
    return firstNumber(item, [
        "nota_final",
        "nota",
        "media",
        "valor",
        "grade",
        "score",
        "pontuacao",
        "resultado",
    ]);
}

function average(values) {
    const valid = values.filter(Number.isFinite);
    if (!valid.length) return null;
    return valid.reduce((sum, value) => sum + value, 0) / valid.length;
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
    return `${formatNumber(value, value % 1 ? 1 : 0)}%`;
}

function isCompleted(session) {
    if (!session || typeof session !== "object") return false;
    if (
        session.concluida === true
        || session.concluido === true
        || session.completed === true
    ) return true;

    const status = String(
        session.status || session.situacao || ""
    ).toLowerCase();

    return (
        status.includes("conclu")
        || status.includes("finaliz")
    );
}

function sessionSubject(session) {
    return firstText(session, [
        "materia",
        "disciplina_nome",
        "subject_name",
        "disciplina",
        "subject",
    ], "Estudo");
}

function sessionTopic(session) {
    return firstText(session, [
        "assunto",
        "conteudo",
        "topic",
        "titulo",
        "title",
    ], "Sem assunto informado");
}

function sessionDuration(session) {
    const value = firstNumber(session, [
        "duracao",
        "duracao_minutos",
        "duration",
        "duration_minutes",
        "minutos",
    ]);

    return Number.isFinite(value)
        ? `${Math.round(value)} min`
        : "duração não informada";
}

function assessmentCount(summary) {
    if (Array.isArray(summary)) return summary.length;

    return firstNumber(summary, [
        "total",
        "total_avaliacoes",
        "avaliacoes",
        "realizadas",
        "respondidas",
        "total_realizadas",
    ]);
}

function assessmentAverage(summary) {
    if (Array.isArray(summary)) {
        return average(
            summary.map(gradeValue)
        );
    }

    return firstNumber(summary, [
        "media",
        "media_geral",
        "nota_media",
        "average",
        "pontuacao_media",
    ]);
}

function makeSuggestion({
    attendancePercent,
    academicAverage,
    pendingSessions,
    totalSessions,
}) {
    const items = [];

    if (
        Number.isFinite(attendancePercent)
        && attendancePercent < 60
    ) {
        items.push({
            title: "Frequência em nível crítico",
            text:
                `Sua presença está em ${formatPercent(attendancePercent)}. `
                + "Confira faltas e justificativas o quanto antes.",
            route: "attendance",
            action: "Ver frequência",
        });
    }

    if (
        Number.isFinite(academicAverage)
        && academicAverage < 7
    ) {
        items.push({
            title: "Reforço acadêmico",
            text:
                `Sua média atual está em ${formatNumber(academicAverage)}. `
                + "Vale priorizar revisão e exercícios dos conteúdos com menor desempenho.",
            route: "grades",
            action: "Ver notas",
        });
    }

    if (pendingSessions > 0) {
        items.push({
            title: "Sessões pendentes",
            text:
                `Você possui ${pendingSessions} `
                + `${pendingSessions === 1 ? "sessão pendente" : "sessões pendentes"}. `
                + "Retomar uma delas é um bom próximo passo.",
            route: "study-sessions",
            action: "Abrir sessões",
        });
    }

    if (totalSessions === 0) {
        items.push({
            title: "Comece a registrar sua rotina",
            text:
                "Ainda não há sessões de estudo registradas. "
                + "Criar a primeira sessão ajuda o Mentor.Edu a acompanhar sua evolução.",
            route: "study-sessions",
            action: "Criar sessão",
        });
    }

    if (!items.length) {
        items.push({
            title: "Rotina em equilíbrio",
            text:
                "Os indicadores disponíveis não mostram nenhuma prioridade imediata. "
                + "Continue registrando seus estudos e acompanhando avaliações e frequência.",
            route: "study-plans",
            action: "Ver meu plano",
        });
    }

    return items.slice(0, 3);
}

function metricCard(label, value, detail) {
    return `
        <article class="student-report-metric">
            <span class="student-report-metric__label">${escapeHtml(label)}</span>
            <strong class="student-report-metric__value">${escapeHtml(value)}</strong>
            <span class="student-report-metric__detail">${escapeHtml(detail)}</span>
        </article>
    `;
}

function collapsibleSection({
    id,
    title,
    subtitle,
    summary,
    content,
    wide = false,
}) {
    return `
        <section class="student-report-section ${wide ? "student-report-section--wide" : ""}">
            <div class="student-report-section__compact-head">
                <div class="student-report-section__compact-copy">
                    <h2>${escapeHtml(title)}</h2>
                    <p>${escapeHtml(subtitle)}</p>
                    ${
                        summary
                            ? `<span class="student-report-section__summary">${escapeHtml(summary)}</span>`
                            : ""
                    }
                </div>

                <button
                    class="student-report-expand"
                    type="button"
                    data-report-toggle="${escapeHtml(id)}"
                    aria-expanded="false"
                    aria-controls="${escapeHtml(id)}"
                >
                    <span>Ver mais</span>
                    <span class="student-report-expand__chevron" aria-hidden="true">⌄</span>
                </button>
            </div>

            <div
                class="student-report-section__details"
                id="${escapeHtml(id)}"
                hidden
            >
                ${content}
            </div>
        </section>
    `;
}

async function loadReportData() {
    const entries = Object.entries(REPORT_ENDPOINTS);

    const settled = await Promise.allSettled(
        entries.map(([, endpoint]) => api.get(endpoint))
    );

    const data = {};
    const unavailable = [];

    settled.forEach((result, index) => {
        const [name] = entries[index];

        if (result.status === "fulfilled") {
            data[name] = result.value;
        } else {
            data[name] = null;
            unavailable.push(name);
        }
    });

    return {
        data,
        unavailable,
    };
}

function bindReportInteractions(container, navigate) {
    container
        .querySelector("[data-generate-report]")
        ?.addEventListener("click", () => {
            document.body.classList.add("student-report-printing");
            const cleanup = () => {
                document.body.classList.remove("student-report-printing");
                window.removeEventListener("afterprint", cleanup);
            };
            window.addEventListener("afterprint", cleanup);
            window.print();
            window.setTimeout(() => {
                document.body.classList.remove("student-report-printing");
            }, 2000);
        });

    container
        .querySelectorAll("[data-report-toggle]")
        .forEach(button => {
            button.addEventListener("click", () => {
                const targetId = button.dataset.reportToggle;
                const target = container.querySelector(
                    `#${CSS.escape(targetId)}`
                );

                if (!target) return;

                const isOpen = (
                    button.getAttribute("aria-expanded")
                    === "true"
                );

                button.setAttribute(
                    "aria-expanded",
                    String(!isOpen),
                );

                target.hidden = isOpen;

                const label = button.querySelector("span:first-child");
                if (label) {
                    label.textContent = isOpen
                        ? "Ver mais"
                        : "Ver menos";
                }
            });
        });

    container
        .querySelectorAll("[data-report-route]")
        .forEach(button => {
            button.addEventListener("click", () => {
                const route = button.dataset.reportRoute;
                if (route) navigate(route);
            });
        });
}

export async function renderStudentReport(container, navigate) {
    const {
        data,
        unavailable,
    } = await loadReportData();

    const grades = asArray(data.grades);
    const sessions = asArray(data.sessions);
    const reflections = asArray(data.reflections);

    const gradeAverage = average(
        grades
            .map(gradeValue)
            .filter(Number.isFinite)
    );

    const summaryAverage = assessmentAverage(
        data.assessments
    );

    const academicAverage = Number.isFinite(summaryAverage)
        ? summaryAverage
        : gradeAverage;

    const totalAssessments = assessmentCount(
        data.assessments
    );

    const attendancePercent = firstNumber(
        data.attendance,
        [
            "percentual_presenca",
            "percentual",
            "presenca_percentual",
            "attendance_percent",
        ],
    );

    const attendanceTotal = firstNumber(
        data.attendance,
        [
            "aulas_registradas",
            "total",
            "aulas",
        ],
    );

    const absences = (
        (firstNumber(
            data.attendance,
            ["faltas_justificadas"]
        ) || 0)
        + (firstNumber(
            data.attendance,
            ["faltas_nao_justificadas"]
        ) || 0)
        + (firstNumber(
            data.attendance,
            ["faltas_pendentes"]
        ) || 0)
    );

    const completedSessions = sessions
        .filter(isCompleted)
        .length;

    const pendingSessions = Math.max(
        0,
        sessions.length - completedSessions,
    );

    const sessionDifficulties = sessions
        .map(item => firstNumber(
            item,
            ["dificuldade", "difficulty"],
        ))
        .filter(Number.isFinite);

    const difficultyAverage = average(
        sessionDifficulties
    );

    const suggestions = makeSuggestion({
        attendancePercent,
        academicAverage,
        pendingSessions,
        totalSessions: sessions.length,
    });

    const latestSessions = sessions.slice(0, 5);
    const reflectionCount = reflections.length;

    const assessmentDetail = Number.isFinite(totalAssessments)
        ? `${Math.round(totalAssessments)} avaliações registradas`
        : grades.length
            ? `${grades.length} notas registradas`
            : "Sem avaliações registradas";

    const attendanceDetail = Number.isFinite(attendanceTotal)
        ? `${Math.round(attendanceTotal)} aulas registradas`
        : "Sem registros de frequência";

    const sessionsDetail = sessions.length
        ? `${pendingSessions} pendentes`
        : "Nenhuma sessão registrada";

    const unavailableMessage = unavailable.length
        ? `
            <div class="student-report-warning">
                Alguns módulos não responderam agora.
                O relatório exibiu apenas os dados disponíveis.
            </div>
        `
        : "";

    const criticalAttendance = (
        Number.isFinite(attendancePercent)
        && attendancePercent < 60
    );

    const criticalAttendanceAlert = criticalAttendance
        ? `
            <div class="student-report-critical-alert" role="alert">
                <div class="student-report-critical-alert__icon">!</div>
                <div>
                    <strong>Frequência em nível crítico</strong>
                    <p>
                        Sua presença está em
                        <strong>${formatPercent(attendancePercent)}</strong>.
                        Esse nível de faltas é preocupante e pode colocar sua
                        aprovação em risco. Confira as faltas e justificativas
                        e verifique as regras de frequência da sua instituição.
                    </p>
                </div>
                <button
                    type="button"
                    data-report-route="attendance"
                >
                    Ver frequência
                </button>
            </div>
        `
        : "";

    const academicContent = `
        <div class="student-report-stat-list">
            <div>
                <span>Média atual</span>
                <strong>
                    ${
                        Number.isFinite(academicAverage)
                            ? formatNumber(academicAverage)
                            : "Sem dados"
                    }
                </strong>
            </div>

            <div>
                <span>Avaliações/notas</span>
                <strong>
                    ${
                        Number.isFinite(totalAssessments)
                            ? Math.round(totalAssessments)
                            : grades.length
                    }
                </strong>
            </div>
        </div>

        <div class="student-report-details-actions">
            <p>
                O relatório usa apenas resultados já registrados
                na plataforma.
            </p>

            <button
                type="button"
                data-report-route="grades"
            >
                Ver notas
            </button>
        </div>
    `;

    const attendanceContent = `
        <div class="student-report-stat-list">
            <div>
                <span>Presença</span>
                <strong>
                    ${
                        Number.isFinite(attendancePercent)
                            ? formatPercent(attendancePercent)
                            : "Sem dados"
                    }
                </strong>
            </div>

            <div>
                <span>Faltas registradas</span>
                <strong>
                    ${
                        Number.isFinite(attendanceTotal)
                            ? absences
                            : "—"
                    }
                </strong>
            </div>
        </div>

        <div class="student-report-details-actions">
            <p>
                Faltas justificadas, não justificadas e pendentes
                entram no total exibido.
            </p>

            <button
                type="button"
                data-report-route="attendance"
            >
                Ver frequência
            </button>
        </div>
    `;

    const studyContent = `
        <div class="student-report-study-summary">
            <div>
                <span>Total de sessões</span>
                <strong>${sessions.length}</strong>
            </div>

            <div>
                <span>Concluídas</span>
                <strong>${completedSessions}</strong>
            </div>

            <div>
                <span>Pendentes</span>
                <strong>${pendingSessions}</strong>
            </div>

            <div>
                <span>Dificuldade média</span>
                <strong>
                    ${
                        Number.isFinite(difficultyAverage)
                            ? `${formatNumber(difficultyAverage)}/5`
                            : "—"
                    }
                </strong>
            </div>
        </div>

        <div class="student-report-session-list">
            ${
                latestSessions.length
                    ? latestSessions.map(session => `
                        <article class="student-report-session">
                            <div>
                                <strong>
                                    ${escapeHtml(sessionSubject(session))}
                                </strong>
                                <span>
                                    ${escapeHtml(sessionTopic(session))}
                                </span>
                            </div>

                            <div class="student-report-session__meta">
                                <span>
                                    ${escapeHtml(sessionDuration(session))}
                                </span>

                                <span
                                    class="
                                        student-report-chip
                                        ${
                                            isCompleted(session)
                                                ? "is-complete"
                                                : "is-pending"
                                        }
                                    "
                                >
                                    ${
                                        isCompleted(session)
                                            ? "Concluída"
                                            : "Pendente"
                                    }
                                </span>
                            </div>
                        </article>
                    `).join("")
                    : `
                        <div class="student-report-empty">
                            Nenhuma sessão de estudo registrada ainda.
                        </div>
                    `
            }
        </div>

        <div class="student-report-details-actions">
            <p>
                Mostrando as sessões mais recentes registradas
                na sua rotina.
            </p>

            <button
                type="button"
                data-report-route="study-sessions"
            >
                Abrir sessões
            </button>
        </div>
    `;

    const suggestionsContent = `
        <div class="student-report-suggestions">
            ${suggestions.map(item => `
                <article class="student-report-suggestion">
                    <div>
                        <strong>${escapeHtml(item.title)}</strong>
                        <p>${escapeHtml(item.text)}</p>
                    </div>

                    <button
                        type="button"
                        data-report-route="${escapeHtml(item.route)}"
                    >
                        ${escapeHtml(item.action)}
                    </button>
                </article>
            `).join("")}
        </div>
    `;

    container.innerHTML = `
        <section class="student-report">
            <header class="student-report-hero">
                <div>
                    <span class="student-report-eyebrow">
                        ETAPA 12A · RELATÓRIO INDIVIDUAL
                    </span>

                    <h1>Meu relatório</h1>

                    <p>
                        Uma visão integrada do seu desempenho,
                        frequência e rotina de estudos.
                    </p>
                </div>

                <div class="student-report-hero__actions">
                    <span class="student-report-status">
                        Dados atuais
                    </span>
                    <button
                        class="student-report-generate"
                        type="button"
                        data-generate-report
                    >
                        Gerar relatório
                    </button>
                </div>
            </header>

            ${unavailableMessage}

            <div class="student-report-metrics">
                ${metricCard(
                    "Média acadêmica",
                    Number.isFinite(academicAverage)
                        ? formatNumber(academicAverage)
                        : "—",
                    assessmentDetail,
                )}

                ${metricCard(
                    "Presença",
                    Number.isFinite(attendancePercent)
                        ? formatPercent(attendancePercent)
                        : "—",
                    attendanceDetail,
                )}

                ${metricCard(
                    "Sessões concluídas",
                    String(completedSessions),
                    sessionsDetail,
                )}

                ${metricCard(
                    "Reflexões de estudo",
                    String(reflectionCount),
                    "Registros do fechamento inteligente",
                )}
            </div>

            ${criticalAttendanceAlert}

            <div class="student-report-grid">
                ${collapsibleSection({
                    id: "report-academic-details",
                    title: "Desempenho acadêmico",
                    subtitle: "Notas e avaliações disponíveis.",
                    summary:
                        Number.isFinite(academicAverage)
                            ? `Média atual: ${formatNumber(academicAverage)}`
                            : "Sem média disponível",
                    content: academicContent,
                })}

                ${collapsibleSection({
                    id: "report-attendance-details",
                    title: "Frequência",
                    subtitle: "Presença geral e situação dos registros.",
                    summary:
                        Number.isFinite(attendancePercent)
                            ? `Presença: ${formatPercent(attendancePercent)}`
                            : "Sem frequência disponível",
                    content: attendanceContent,
                })}
            </div>

            ${collapsibleSection({
                id: "report-study-details",
                title: "Rotina de estudos",
                subtitle: "Sessões registradas e situação atual da sua rotina.",
                summary:
                    sessions.length
                        ? `${sessions.length} sessões · ${pendingSessions} pendentes`
                        : "Nenhuma sessão registrada",
                content: studyContent,
                wide: true,
            })}

            ${collapsibleSection({
                id: "report-next-steps-details",
                title: "Próximos passos",
                subtitle: "Prioridades sugeridas a partir dos seus indicadores.",
                summary:
                    `${suggestions.length} ${
                        suggestions.length === 1
                            ? "sugestão disponível"
                            : "sugestões disponíveis"
                    }`,
                content: suggestionsContent,
                wide: true,
            })}

            <footer class="student-report-footer">
                <span>
                    Relatório gerado com dados já existentes no Mentor.Edu.
                </span>
                <span>
                    Etapa 12A · versão 2
                </span>
            </footer>
        </section>
    `;

    bindReportInteractions(
        container,
        navigate,
    );
}
