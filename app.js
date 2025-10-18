document.addEventListener('DOMContentLoaded', async () => {
    const form = document.getElementById('schedule-form');
    const scheduleList = document.getElementById('schedule-list');
    const dayMap = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

    // --- Comprobación de soporte de APIs ---
    const notificationSupport = 'Notification' in window;
    const swSupport = 'serviceWorker' in navigator;
    const triggerSupport = notificationSupport && 'showTrigger' in Notification.prototype;

    if (!notificationSupport || !swSupport) {
        alert('Este navegador no soporta notificaciones o Service Workers, la funcionalidad principal no estará disponible.');
        form.querySelectorAll('input, button').forEach(el => el.disabled = true);
        return;
    }

    if (!triggerSupport) {
        alert('Advertencia: Tu navegador no soporta la programación de notificaciones en segundo plano. Las notificaciones solo funcionarán si la aplicación está abierta.');
    }

    await Notification.requestPermission();
    const registration = await navigator.serviceWorker.ready;

    // --- Funciones de Ayuda ---
    const getSchedules = () => JSON.parse(localStorage.getItem('schedules')) || [];
    const saveSchedules = (schedules) => localStorage.setItem('schedules', JSON.stringify(schedules));

    const getNextTimestamp = (schedule) => {
        const now = new Date();
        const [hour, minute] = schedule.time.split(':').map(Number);

        for (let i = 0; i < 7; i++) {
            const potentialDate = new Date();
            potentialDate.setDate(now.getDate() + i);
            potentialDate.setHours(hour, minute, 0, 0);
            const dayOfWeek = potentialDate.getDay();

            if (schedule.days.includes(dayOfWeek) && potentialDate > now) {
                return potentialDate.getTime();
            }
        }

        for (let i = 7; i < 14; i++) {
            const potentialDate = new Date();
            potentialDate.setDate(now.getDate() + i);
            potentialDate.setHours(hour, minute, 0, 0);
            const dayOfWeek = potentialDate.getDay();
            if (schedule.days.includes(dayOfWeek)) {
                return potentialDate.getTime();
            }
        }
        return null;
    };

    const scheduleNextNotification = async (schedule) => {
        if (!triggerSupport) return;
        const timestamp = getNextTimestamp(schedule);
        if (!timestamp) return;

        try {
            await registration.showNotification('URL Programada', {
                body: `Es hora de abrir: ${schedule.url}`,
                icon: 'images/icon-192x192.svg',
                tag: 'schedule-' + schedule.id,
                requireInteraction: true,
                data: { url: schedule.url, schedule: schedule },
                showTrigger: new TimestampTrigger(timestamp)
            });
        } catch (e) {
            console.error('Error al programar la notificación:', e);
        }
    };

    const cancelNotification = async (scheduleId) => {
        if (!triggerSupport) return;
        const tag = 'schedule-' + scheduleId;
        const notifications = await registration.getNotifications({ tag: tag });
        notifications.forEach(notification => notification.close());
    };

    const renderSchedules = () => {
        scheduleList.innerHTML = '';
        const schedules = getSchedules();
        if (schedules.length === 0) {
            scheduleList.innerHTML = '<li>No hay programaciones activas.</li>';
            return;
        }
        schedules.forEach((schedule, index) => {
            const li = document.createElement('li');
            const days = schedule.days.map(d => dayMap[d]).join(', ');
            li.innerHTML = `
                <div class="info">
                    <div class="url">${schedule.url}</div>
                    <div class="details">
                        <span class="time">${schedule.time}</span> | <span class="days">${days}</span>
                    </div>
                </div>
                <button class="delete-btn" data-index="${index}">Eliminar</button>
            `;
            scheduleList.appendChild(li);
        });
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const url = document.getElementById('url').value;
        const time = document.getElementById('time').value;
        const selectedDays = [...document.querySelectorAll('.days-container input:checked')].map(d => parseInt(d.value));

        if (selectedDays.length === 0) {
            alert('Por favor, selecciona al menos un día de la semana.');
            return;
        }

        const newSchedule = { id: Date.now(), url, time, days: selectedDays };
        const schedules = getSchedules();
        schedules.push(newSchedule);
        saveSchedules(schedules);
        await scheduleNextNotification(newSchedule);
        renderSchedules();
        form.reset();
    });

    scheduleList.addEventListener('click', async (e) => {
        if (e.target.classList.contains('delete-btn')) {
            const index = parseInt(e.target.dataset.index);
            let schedules = getSchedules();
            const scheduleToDelete = schedules[index];
            if (scheduleToDelete) {
                await cancelNotification(scheduleToDelete.id);
            }
            schedules.splice(index, 1);
            saveSchedules(schedules);
            renderSchedules();
        }
    });

    const syncSchedules = async () => {
        if (!triggerSupport) {
            renderSchedules();
            return;
        }
        const schedules = getSchedules();
        const pendingNotifications = await registration.getNotifications();
        const scheduledTags = pendingNotifications.map(n => n.tag);

        for (const schedule of schedules) {
            const expectedTag = 'schedule-' + schedule.id;
            if (!scheduledTags.includes(expectedTag)) {
                await scheduleNextNotification(schedule);
            }
        }
        renderSchedules();
    };

    syncSchedules();
});