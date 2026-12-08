import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("riscos", "0009_processo_comentariomonitoramento"),
    ]

    operations = [
        migrations.AddField(
            model_name="risco",
            name="criado_em",
            field=models.DateTimeField(
                auto_now_add=True,
                db_column="criado_em",
                default=django.utils.timezone.now,
            ),
            preserve_default=False,
        ),
    ]
