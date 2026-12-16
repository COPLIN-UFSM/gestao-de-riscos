import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("riscos", "0010_risco_criado_em"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="planoacao",
            name="criado_por",
            field=models.ForeignKey(
                blank=True,
                db_column="id_criado_por",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="planos_acao_criados",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="planoacao",
            name="criado_em",
            field=models.DateTimeField(
                auto_now_add=True,
                db_column="criado_em",
                default=django.utils.timezone.now,
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="planoacao",
            name="atualizado_por",
            field=models.ForeignKey(
                blank=True,
                db_column="id_atualizado_por",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="planos_acao_atualizados",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="planoacao",
            name="atualizado_em",
            field=models.DateTimeField(blank=True, db_column="atualizado_em", null=True),
        ),
        migrations.AddField(
            model_name="historicoplano",
            name="usuario",
            field=models.ForeignKey(
                blank=True,
                db_column="id_usuario",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="historicos_risco",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="historicoplano",
            name="plano_acao",
            field=models.ForeignKey(
                blank=True,
                db_column="id_plano_acao",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="historico",
                to="riscos.planoacao",
            ),
        ),
        migrations.AddField(
            model_name="historicoplano",
            name="monitoramento",
            field=models.ForeignKey(
                blank=True,
                db_column="id_monitoramento",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="historico",
                to="riscos.monitoramento",
            ),
        ),
        migrations.AddField(
            model_name="monitoramento",
            name="criado_por",
            field=models.ForeignKey(
                blank=True,
                db_column="id_criado_por",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="monitoramentos_criados",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="monitoramento",
            name="criado_em",
            field=models.DateTimeField(
                auto_now_add=True,
                db_column="criado_em",
                default=django.utils.timezone.now,
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="monitoramento",
            name="atualizado_por",
            field=models.ForeignKey(
                blank=True,
                db_column="id_atualizado_por",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="monitoramentos_atualizados",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name="monitoramento",
            name="atualizado_em",
            field=models.DateTimeField(blank=True, db_column="atualizado_em", null=True),
        ),
    ]
